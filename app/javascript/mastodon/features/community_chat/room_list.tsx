import { useCallback } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';
import { Link } from 'react-router-dom';

import type { ApiChatRoomJSON } from 'mastodon/api_types/chat_rooms';
import { me } from 'mastodon/initial_state';

import { ChatIcon } from './icons';
import { matchesRoom, nameOf, roomOthers, roomTitle, shortTime } from './utils';

const messages = defineMessages({
  title: { id: 'community.chat.title', defaultMessage: 'Chats' },
  newChat: { id: 'community.chat.new', defaultMessage: 'New chat' },
  search: { id: 'community.chat.search', defaultMessage: 'Search chats' },
  mine: { id: 'community.chat.tab_mine', defaultMessage: 'My chats' },
  all: { id: 'community.chat.tab_all', defaultMessage: 'All chats' },
  unread: { id: 'community.chat.unread', defaultMessage: 'Unread' },
  empty: { id: 'community.chat.empty_room', defaultMessage: '(no one left)' },
});

export type ChatTab = 'mine' | 'all';

const RoomAvatar: React.FC<{ room: ApiChatRoomJSON }> = ({ room }) => {
  const others = roomOthers(room, me);
  const [first, second] = others;
  const group = others.length > 1;

  return (
    <span
      className={classNames('community-chat__avatar', {
        'community-chat__avatar--group': group,
      })}
      aria-hidden='true'
    >
      {first ? <img src={first.avatar} alt='' /> : <span />}
      {group && second && <img src={second.avatar} alt='' />}
    </span>
  );
};

export const RoomList: React.FC<{
  rooms: ApiChatRoomJSON[] | null;
  failed: boolean;
  currentId?: string;
  query: string;
  onQueryChange: (value: string) => void;
  tab: ChatTab;
  onTabChange?: (tab: ChatTab) => void;
  onNewChat: () => void;
  onRetry: () => void;
}> = ({
  rooms,
  failed,
  currentId,
  query,
  onQueryChange,
  tab,
  onTabChange,
  onNewChat,
  onRetry,
}) => {
  const intl = useIntl();
  const handleQuery = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onQueryChange(e.target.value);
    },
    [onQueryChange],
  );
  const handleTab = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      onTabChange?.(e.currentTarget.dataset.tab === 'all' ? 'all' : 'mine');
    },
    [onTabChange],
  );
  const shown = rooms?.filter((room) => matchesRoom(room, me, query)) ?? [];

  return (
    <>
      <div className='community-chat__header'>
        <h1 className='community-chat__title'>
          {intl.formatMessage(messages.title)}
        </h1>
        <button
          type='button'
          className='community-chat__icon-button community-chat__icon-button--accent'
          aria-label={intl.formatMessage(messages.newChat)}
          title={intl.formatMessage(messages.newChat)}
          onClick={onNewChat}
        >
          <ChatIcon name='newChat' />
        </button>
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

      {onTabChange && (
        <div className='community-chat__tabs' role='tablist'>
          {(['mine', 'all'] as const).map((id) => (
            <button
              key={id}
              type='button'
              role='tab'
              aria-selected={tab === id}
              className={classNames('community-chat__tab', {
                'community-chat__tab--active': tab === id,
              })}
              data-tab={id}
              onClick={handleTab}
            >
              <span>{intl.formatMessage(messages[id])}</span>
            </button>
          ))}
        </div>
      )}

      {tab === 'all' && (
        <p className='community-chat__hint community-chat__hint--band'>
          <FormattedMessage
            id='community.chat.all_hint'
            defaultMessage='Operators only: shows every chat, including ones you were not invited to.'
          />
        </p>
      )}

      <div className='community-chat__rooms'>
        {shown.map((room) => {
          const title =
            roomTitle(room, me) || intl.formatMessage(messages.empty);
          const last = room.last_message;
          const sender = last
            ? room.accounts.find((account) => account.id === last.account_id)
            : undefined;
          const preview = last
            ? room.group && sender && sender.id !== me
              ? `${nameOf(sender)}: ${last.text}`
              : last.text
            : '';

          return (
            <Link
              key={room.id}
              to={`/chats/${room.id}`}
              className={classNames('community-chat__room', {
                'community-chat__room--active': room.id === currentId,
              })}
              aria-current={room.id === currentId ? 'page' : undefined}
            >
              <RoomAvatar room={room} />
              <span className='community-chat__room-body'>
                <span className='community-chat__room-top'>
                  <b className='community-chat__room-title'>{title}</b>
                  {last && (
                    <span className='community-chat__room-time'>
                      {shortTime(intl, last.created_at)}
                    </span>
                  )}
                </span>
                <span className='community-chat__room-preview'>
                  {preview}
                  {room.unread && (
                    <span
                      className='community-chat__dot'
                      title={intl.formatMessage(messages.unread)}
                      aria-label={intl.formatMessage(messages.unread)}
                    />
                  )}
                </span>
                {tab === 'all' && !room.member && (
                  <span className='community-chat__pill'>
                    <FormattedMessage
                      id='community.chat.not_invited'
                      defaultMessage='Not invited'
                    />
                  </span>
                )}
              </span>
            </Link>
          );
        })}

        {rooms && shown.length === 0 && (
          <p className='community-chat__hint community-chat__hint--center'>
            {query.trim() ? (
              <FormattedMessage
                id='community.chat.no_match'
                defaultMessage='No chats match.'
              />
            ) : (
              <FormattedMessage
                id='community.chat.no_rooms'
                defaultMessage='No chats yet.'
              />
            )}
          </p>
        )}

        {!rooms && failed && (
          <p className='community-chat__hint community-chat__hint--center'>
            <button type='button' className='link-button' onClick={onRetry}>
              <FormattedMessage
                id='community.chat.retry'
                defaultMessage='Could not load. Try again'
              />
            </button>
          </p>
        )}
      </div>
    </>
  );
};
