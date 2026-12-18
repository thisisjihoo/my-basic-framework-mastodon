import { useCallback, useEffect, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';

import { showAlertForError } from 'mastodon/actions/alerts';
import {
  apiCreateChatRoom,
  apiSearchChatAccounts,
} from 'mastodon/api/chat_rooms';
import type { ApiAccountJSON } from 'mastodon/api_types/accounts';
import type { ApiChatRoomJSON } from 'mastodon/api_types/chat_rooms';
import { useAppDispatch } from 'mastodon/store';

import { ChatIcon } from './icons';
import { useEscape } from './use_escape';
import { nameOf } from './utils';

const messages = defineMessages({
  newChat: { id: 'community.chat.new', defaultMessage: 'New chat' },
  newGroup: {
    id: 'community.chat.new_group',
    defaultMessage: 'Create a group chat',
  },
  back: { id: 'community.chat.back', defaultMessage: 'Back' },
  search: {
    id: 'community.chat.search_people',
    defaultMessage: 'Search characters',
  },
  roomName: {
    id: 'community.chat.room_name',
    defaultMessage: 'Chat name (optional)',
  },
});

// 서버의 ChatRoom::NAME_LIMIT와 같다
const NAME_LIMIT = 30;

// 새 채팅(시안 ChatNewWide·ChatNewNarrow·ChatRoomNew).
// 한 명을 누르면 바로 그 사람과의 방으로 가고(없으면 빈 방을 만든다),
// "단체 채팅 만들기"에서는 2명 이상 고른 뒤 "다음" → 방 이름(선택)을 정하고 "만들기".
export const NewChat: React.FC<{
  onClose: () => void;
  onCreated: (room: ApiChatRoomJSON) => void;
}> = ({ onClose, onCreated }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const [group, setGroup] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ApiAccountJSON[] | null>(null);
  const [selected, setSelected] = useState<ApiAccountJSON[]>([]);
  const [busy, setBusy] = useState(false);
  // 단체 방: 사람을 다 고른 뒤 방 이름을 정하는 단계
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      apiSearchChatAccounts(query.trim())
        .then((accounts) => {
          if (!cancelled) {
            setResults(accounts);
          }
          return accounts;
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setResults([]);
            dispatch(showAlertForError(error));
          }
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dispatch, query]);

  const create = useCallback(
    (accountIds: string[], roomName?: string) => {
      setBusy(true);
      apiCreateChatRoom(accountIds, roomName)
        .then((room) => {
          onCreated(room);
          return room;
        })
        .catch((error: unknown) => {
          dispatch(showAlertForError(error));
        })
        .finally(() => {
          setBusy(false);
        });
    },
    [dispatch, onCreated],
  );

  const handleBack = useCallback(() => {
    if (naming) {
      setNaming(false);
    } else if (group) {
      setGroup(false);
      setSelected([]);
    } else {
      onClose();
    }
  }, [naming, group, onClose]);

  // Esc = 뒤로(이름 단계 → 사람 고르기 → 새 채팅 닫기). 뒤에 열린 대화방보다 먼저 받는다.
  useEscape(handleBack, true);

  const handleQuery = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
  }, []);

  const handleStartGroup = useCallback(() => {
    setGroup(true);
  }, []);

  const handlePick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const account = results?.find(
        ({ id }) => id === e.currentTarget.dataset.id,
      );

      if (!account) {
        return;
      }

      if (!group) {
        create([account.id]);
        return;
      }

      setSelected((list) =>
        list.some(({ id }) => id === account.id)
          ? list.filter(({ id }) => id !== account.id)
          : [...list, account],
      );
    },
    [group, create, results],
  );

  const handleNext = useCallback(() => {
    if (selected.length >= 2) {
      setNaming(true);
    }
  }, [selected]);

  const handleName = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value);
  }, []);

  const handleCreateGroup = useCallback(() => {
    if (selected.length >= 2) {
      create(
        selected.map(({ id }) => id),
        name.trim(),
      );
    }
  }, [create, selected, name]);

  const canNext = selected.length >= 2 && !busy;
  const memberNames = selected.map(nameOf).join(', ');

  if (naming) {
    return (
      <>
        <div className='community-chat__header community-chat__header--bordered'>
          <button
            type='button'
            className='community-chat__icon-button'
            aria-label={intl.formatMessage(messages.back)}
            title={intl.formatMessage(messages.back)}
            onClick={handleBack}
          >
            <ChatIcon name='back' />
          </button>
          <h1 className='community-chat__title'>
            {intl.formatMessage(messages.newGroup)}
          </h1>
          <button
            type='button'
            className='community-chat__next'
            disabled={!canNext}
            onClick={handleCreateGroup}
          >
            <FormattedMessage
              id='community.chat.create'
              defaultMessage='Create'
            />
          </button>
        </div>

        <div className='community-chat__search'>
          <label>
            <input
              type='text'
              aria-label={intl.formatMessage(messages.roomName)}
              placeholder={intl.formatMessage(messages.roomName)}
              maxLength={NAME_LIMIT}
              value={name}
              onChange={handleName}
            />
            <span className='community-chat__counter'>
              {name.length}/{NAME_LIMIT}
            </span>
          </label>
        </div>

        <p className='community-chat__hint community-chat__hint--pad'>
          <FormattedMessage
            id='community.chat.room_name_hint'
            defaultMessage='Everyone in the chat sees this name. If left empty, it shows the participants: {names}'
            values={{ names: memberNames }}
          />
        </p>

        <div className='community-chat__rooms'>
          {selected.map((account) => (
            <div key={account.id} className='community-chat__person'>
              <img
                className='community-chat__person-avatar'
                src={account.avatar}
                alt=''
              />
              <span className='community-chat__person-body'>
                <b className='community-chat__person-name'>{nameOf(account)}</b>
                <span className='community-chat__person-handle'>
                  @{account.acct}
                </span>
              </span>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <div className='community-chat__header community-chat__header--bordered'>
        <button
          type='button'
          className='community-chat__icon-button'
          aria-label={intl.formatMessage(messages.back)}
          title={intl.formatMessage(messages.back)}
          onClick={handleBack}
        >
          <ChatIcon name='back' />
        </button>
        <h1 className='community-chat__title'>
          {intl.formatMessage(group ? messages.newGroup : messages.newChat)}
        </h1>
        {group && (
          <button
            type='button'
            className='community-chat__next'
            disabled={!canNext}
            onClick={handleNext}
          >
            <FormattedMessage id='community.chat.next' defaultMessage='Next' />
          </button>
        )}
      </div>

      <div className='community-chat__search'>
        <label>
          <ChatIcon name='search' />
          <input
            type='search'
            aria-label={intl.formatMessage(messages.search)}
            placeholder={intl.formatMessage(messages.search)}
            value={query}
            onChange={handleQuery}
          />
        </label>
      </div>

      {group ? (
        <p className='community-chat__hint community-chat__hint--pad'>
          <FormattedMessage
            id='community.chat.group_hint'
            defaultMessage='Choose at least 2 people. · {count} selected'
            values={{ count: selected.length }}
          />
        </p>
      ) : (
        <button
          type='button'
          className='community-chat__person'
          onClick={handleStartGroup}
        >
          <span className='community-chat__group-icon'>
            <ChatIcon name='group' />
          </span>
          <b className='community-chat__person-name'>
            {intl.formatMessage(messages.newGroup)}
          </b>
          <ChatIcon name='chevron' />
        </button>
      )}

      <div className='community-chat__rooms'>
        {results?.map((account) => {
          const on = selected.some(({ id }) => id === account.id);

          return (
            <button
              key={account.id}
              type='button'
              className='community-chat__person'
              aria-pressed={group ? on : undefined}
              disabled={busy}
              data-id={account.id}
              onClick={handlePick}
            >
              <img
                className='community-chat__person-avatar'
                src={account.avatar}
                alt=''
              />
              <span className='community-chat__person-body'>
                <b className='community-chat__person-name'>{nameOf(account)}</b>
                <span className='community-chat__person-handle'>
                  @{account.acct}
                </span>
              </span>
              {group && (
                <span
                  className={classNames('community-chat__check', {
                    'community-chat__check--on': on,
                  })}
                  aria-hidden='true'
                >
                  {on && <ChatIcon name='check' />}
                </span>
              )}
            </button>
          );
        })}

        {results?.length === 0 && (
          <p className='community-chat__hint community-chat__hint--center'>
            <FormattedMessage
              id='community.chat.no_people'
              defaultMessage='No characters found.'
            />
          </p>
        )}
      </div>
    </>
  );
};
