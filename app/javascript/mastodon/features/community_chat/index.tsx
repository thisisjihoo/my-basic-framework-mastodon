import { useCallback, useEffect, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';
import { useHistory, useRouteMatch } from 'react-router-dom';

import { Helmet } from '@unhead/react/helmet';

import { apiGetChatRoom, apiGetChatRooms } from 'mastodon/api/chat_rooms';
import type { ApiChatRoomJSON } from 'mastodon/api_types/chat_rooms';
import { LoadingIndicator } from 'mastodon/components/loading_indicator';
import { useIdentity } from 'mastodon/identity_context';
import { canViewAllContent } from 'mastodon/permissions';
import { useAppSelector } from 'mastodon/store';

import { NewChat } from './new_chat';
import { ChatRoom } from './room';
import type { ChatTab } from './room_list';
import { RoomList } from './room_list';

const messages = defineMessages({
  title: { id: 'community.chat.title', defaultMessage: 'Chats' },
});

// 채팅(시안 Chat·ChatGroupNarrow·ChatNew*·ChatLeave*).
// 넓은 화면은 목록과 대화방을 나란히, 좁은 화면(1100px 미만)은 따로 보여 준다.
// 여기서 감추는 것은 보기 편하게 하려는 것이고, 권한은 서버가 검사한다.
export const CommunityChat: React.FC = () => {
  const intl = useIntl();
  const history = useHistory();
  const { permissions } = useIdentity();
  const canViewAll = canViewAllContent(permissions);
  const match = useRouteMatch<{ id: string }>('/chats/:id');
  const roomId = match?.params.id;
  const seq = useAppSelector((state) => state.chats.seq);

  const [tab, setTab] = useState<ChatTab>('mine');
  const [rooms, setRooms] = useState<ApiChatRoomJSON[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  // 목록에 없는 방(다른 탭의 방 등)을 주소로 열었을 때
  const [extraRoom, setExtraRoom] = useState<ApiChatRoomJSON | null>(null);
  const [missingId, setMissingId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    apiGetChatRooms(tab === 'all')
      .then((result) => {
        if (!cancelled) {
          setRooms(result);
          setFailed(false);
        }
        return result;
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tab, seq, reloadKey]);

  const listed = rooms?.find((room) => room.id === roomId);

  useEffect(() => {
    if (!roomId || !rooms || listed) {
      return;
    }

    let cancelled = false;

    apiGetChatRoom(roomId)
      .then((room) => {
        if (!cancelled) {
          setExtraRoom(room);
        }
        return room;
      })
      .catch(() => {
        if (!cancelled) {
          setExtraRoom(null);
          setMissingId(roomId);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [roomId, rooms, listed]);

  const current = listed ?? (extraRoom?.id === roomId ? extraRoom : undefined);

  const handleTab = useCallback((next: ChatTab) => {
    setRooms(null);
    setTab(next);
  }, []);

  const handleCreated = useCallback(
    (room: ApiChatRoomJSON) => {
      setNewChatOpen(false);
      setExtraRoom(room);
      setReloadKey((key) => key + 1);
      history.push(`/chats/${room.id}`);
    },
    [history],
  );

  const handleBack = useCallback(() => {
    history.push('/chats');
  }, [history]);

  const handleLeft = useCallback(() => {
    setExtraRoom(null);
    setReloadKey((key) => key + 1);
    history.replace('/chats');
  }, [history]);

  const openNewChat = useCallback(() => {
    setNewChatOpen(true);
  }, []);

  const closeNewChat = useCallback(() => {
    setNewChatOpen(false);
  }, []);

  const retry = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  let thread: React.ReactNode;

  if (current) {
    thread = (
      <ChatRoom
        key={current.id}
        room={current}
        onBack={handleBack}
        onLeft={handleLeft}
      />
    );
  } else if (roomId && missingId === roomId) {
    thread = (
      <div className='community-chat__placeholder'>
        <p className='community-chat__hint'>
          <FormattedMessage
            id='community.chat.not_found'
            defaultMessage='This chat does not exist or you cannot see it.'
          />
        </p>
        <button
          type='button'
          className='community-chat__primary'
          onClick={handleBack}
        >
          <FormattedMessage
            id='community.chat.back_to_list'
            defaultMessage='Back to chats'
          />
        </button>
      </div>
    );
  } else if (roomId) {
    thread = <LoadingIndicator />;
  } else {
    thread = (
      <div className='community-chat__placeholder'>
        <h2>
          <FormattedMessage
            id='community.chat.pick_title'
            defaultMessage='Choose a chat'
          />
        </h2>
        <p className='community-chat__hint'>
          <FormattedMessage
            id='community.chat.pick_hint'
            defaultMessage='Pick one from the list or start a new chat.'
          />
        </p>
        <button
          type='button'
          className='community-chat__primary'
          onClick={openNewChat}
        >
          <FormattedMessage id='community.chat.new' defaultMessage='New chat' />
        </button>
      </div>
    );
  }

  return (
    <div
      className={classNames('community-chat', {
        'community-chat--room-open': !!roomId,
        'community-chat--new-open': newChatOpen,
      })}
    >
      <section
        className='community-chat__list'
        aria-label={intl.formatMessage(messages.title)}
      >
        {newChatOpen ? (
          <NewChat onClose={closeNewChat} onCreated={handleCreated} />
        ) : (
          <RoomList
            rooms={rooms}
            failed={failed}
            currentId={roomId}
            query={query}
            onQueryChange={setQuery}
            tab={tab}
            onTabChange={canViewAll ? handleTab : undefined}
            onNewChat={openNewChat}
            onRetry={retry}
          />
        )}
      </section>

      <section className='community-chat__thread'>{thread}</section>

      <Helmet>
        <title>{intl.formatMessage(messages.title)}</title>
        <meta name='robots' content='noindex' />
      </Helmet>
    </div>
  );
};

// eslint-disable-next-line import/no-default-export
export default CommunityChat;
