import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';
import { Link } from 'react-router-dom';

import { showAlertForError } from 'mastodon/actions/alerts';
import { openModal } from 'mastodon/actions/modal';
import {
  apiGetChatMessages,
  apiLeaveChatRoom,
  apiReadChatRoom,
  apiSendChatMessage,
} from 'mastodon/api/chat_rooms';
import type {
  ApiChatMessageJSON,
  ApiChatRoomJSON,
} from 'mastodon/api_types/chat_rooms';
import { compareId } from 'mastodon/compare_id';
import { me } from 'mastodon/initial_state';
import { fetchChatUnreadCount } from 'mastodon/reducers/slices/chats';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { ChatIcon } from './icons';
import { useEscape } from './use_escape';
import { nameOf, roomOthers, roomTitle, sameRun, shortTime } from './utils';

const PAGE = 40;

const messages = defineMessages({
  back: { id: 'community.chat.back_to_list', defaultMessage: 'Back to chats' },
  menu: { id: 'community.chat.menu', defaultMessage: 'Chat menu' },
  leave: { id: 'community.chat.leave', defaultMessage: 'Leave chat' },
  leaveTitle: {
    id: 'community.chat.leave_title',
    defaultMessage: 'Leave this chat?',
  },
  leaveMessage: {
    id: 'community.chat.leave_message',
    defaultMessage: 'After leaving, you can no longer see this chat.',
  },
  yes: { id: 'community.chat.yes', defaultMessage: 'Yes' },
  no: { id: 'community.chat.no', defaultMessage: 'No' },
  input: { id: 'community.chat.input', defaultMessage: 'Message' },
  placeholder: {
    id: 'community.chat.placeholder',
    defaultMessage: 'Type a message',
  },
  send: { id: 'community.chat.send', defaultMessage: 'Send' },
  meOperator: {
    id: 'community.chat.me_operator',
    defaultMessage: 'Me · operator',
  },
  unreadCount: {
    id: 'community.chat.unread_count',
    defaultMessage: '{count} unread',
  },
  meTag: { id: 'community.chat.me_tag', defaultMessage: 'Me' },
  members: {
    id: 'community.chat.members',
    defaultMessage: '{count} participants',
  },
  empty: { id: 'community.chat.empty_room', defaultMessage: '(no one left)' },
});

const byOldest = (messages: ApiChatMessageJSON[]) =>
  [...messages].sort((a, b) => compareId(a.id, b.id));

// 새로 받은 메시지를 합친다(같은 id는 새 것으로 바꿔서 안 읽은 수를 갱신한다).
const merge = (list: ApiChatMessageJSON[], incoming: ApiChatMessageJSON[]) => {
  const byId = new Map(list.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));

  return byOldest([...byId.values()]);
};

// 최근 메시지 한 쪽(page)을 다시 받았을 때 화면 목록을 고친다.
// - page가 덮는 범위는 page로 바꾼다(그사이 지워진 메시지는 빠지고, 고친 메시지는 바뀐다).
// - page가 꽉 찼는데 지금 목록과 이어지지 않으면(끊긴 동안 PAGE개보다 많이 옴) 사이가 비지 않게
//   page만 남기고, 그 앞은 "이전 메시지 더 보기"로 다시 불러오게 한다.
// @returns [새 목록, 더 불러올 것이 있는가(모르면 undefined)]
const refresh = (
  list: ApiChatMessageJSON[] | null,
  page: ApiChatMessageJSON[],
): [ApiChatMessageJSON[], boolean | undefined] => {
  const fresh = byOldest(page);
  const full = page.length === PAGE;

  if (list === null) {
    return [fresh, full];
  }

  const oldestFresh = fresh[0];

  if (!oldestFresh) {
    return [[], false];
  }

  const newestKnown = list.at(-1);

  if (full && newestKnown && compareId(oldestFresh.id, newestKnown.id) > 0) {
    return [fresh, true];
  }

  // page가 꽉 차지 않았으면 방의 메시지 전부이므로, 그보다 오래된 것도 남기지 않는다.
  const older = full
    ? list.filter((message) => compareId(message.id, oldestFresh.id) < 0)
    : [];

  return [[...older, ...fresh], undefined];
};

// 대화방. 방이 바뀌면 부모가 key로 새로 만든다.
export const ChatRoom: React.FC<{
  room: ApiChatRoomJSON;
  onBack: () => void;
  onLeft: () => void;
}> = ({ room, onBack, onLeft }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const changed = useAppSelector((state) => state.chats.changed[room.id]);
  const resync = useAppSelector((state) => state.chats.resync);
  const [list, setList] = useState<ApiChatMessageJSON[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // 단체 방: 지금 방에 있는 사람 목록 펼치기
  const [membersOpen, setMembersOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const membersRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const lastRead = useRef<string | null>(null);
  const roomId = room.id;

  // 처음과 실시간 알림 때: 최근 메시지를 다시 받아 합친다.
  useEffect(() => {
    let cancelled = false;

    apiGetChatMessages(roomId)
      .then((page) => {
        if (cancelled) {
          return page;
        }
        setList((current) => {
          const [next, more] = refresh(current, page);
          if (more !== undefined) {
            setHasMore(more);
          }
          return next;
        });
        return page;
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          dispatch(showAlertForError(error));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dispatch, roomId, changed, resync]);

  // 보고 있으면 읽음. 운영 열람(참여자가 아님)은 서버가 참여자의 읽음으로 치지 않고
  // 내 채팅 배지용 열람 기록만 남긴다.
  const latestId = list?.at(-1)?.id;

  useEffect(() => {
    if (!latestId) {
      return;
    }

    const markRead = () => {
      if (
        document.visibilityState !== 'visible' ||
        lastRead.current === latestId
      ) {
        return;
      }
      lastRead.current = latestId;
      void apiReadChatRoom(roomId, latestId)
        .then(() => dispatch(fetchChatUnreadCount()))
        .catch(() => {
          lastRead.current = null;
        });
    };

    markRead();
    document.addEventListener('visibilitychange', markRead);

    return () => {
      document.removeEventListener('visibilitychange', markRead);
    };
  }, [dispatch, roomId, latestId]);

  useLayoutEffect(() => {
    const node = scrollRef.current;

    if (node && stickToBottom.current) {
      node.scrollTop = node.scrollHeight;
    }
  }, [list]);

  const handleScroll = useCallback(() => {
    const node = scrollRef.current;

    if (node) {
      stickToBottom.current =
        node.scrollHeight - node.scrollTop - node.clientHeight < 40;
    }
  }, []);

  const handleLoadOlder = useCallback(() => {
    const oldest = list?.[0];

    if (!oldest) {
      return;
    }

    stickToBottom.current = false;
    apiGetChatMessages(roomId, { max_id: oldest.id })
      .then((page) => {
        setHasMore(page.length === PAGE);
        setList((current) => merge(current ?? [], page));
        return page;
      })
      .catch((error: unknown) => {
        dispatch(showAlertForError(error));
      });
  }, [dispatch, list, roomId]);

  const handleSend = useCallback(() => {
    const text = draft.trim();

    if (!text || sending) {
      return;
    }

    setSending(true);
    apiSendChatMessage(roomId, text)
      .then((message) => {
        stickToBottom.current = true;
        setDraft('');
        setList((current) => merge(current ?? [], [message]));
        return message;
      })
      .catch((error: unknown) => {
        dispatch(showAlertForError(error));
      })
      .finally(() => {
        setSending(false);
      });
  }, [dispatch, draft, roomId, sending]);

  const toggleMenu = useCallback(() => {
    setMenuOpen((open) => !open);
  }, []);

  const toggleMembers = useCallback(() => {
    setMembersOpen((open) => !open);
  }, []);

  // Esc: 열린 메뉴·참여자 목록을 먼저 닫고, 없으면 목록으로 돌아간다.
  const handleEscape = useCallback(() => {
    if (menuOpen) {
      setMenuOpen(false);
    } else if (membersOpen) {
      setMembersOpen(false);
    } else {
      onBack();
    }
  }, [menuOpen, membersOpen, onBack]);

  useEscape(handleEscape);

  // 팝업 바깥을 누르면 닫는다(참여자 목록, 점 3개 메뉴).
  useEffect(() => {
    if (!membersOpen && !menuOpen) {
      return;
    }

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;

      if (!membersRef.current?.contains(target)) {
        setMembersOpen(false);
      }

      if (!menuRef.current?.contains(target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [membersOpen, menuOpen]);

  const handleDraft = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setDraft(e.target.value);
    },
    [],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // 한글 조합 중 Enter는 글자를 끝내는 것이라 보내지 않는다.
      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  const handleLeave = useCallback(() => {
    setMenuOpen(false);
    dispatch(
      openModal({
        modalType: 'CONFIRM',
        modalProps: {
          title: intl.formatMessage(messages.leaveTitle),
          message: intl.formatMessage(messages.leaveMessage),
          confirm: intl.formatMessage(messages.yes),
          cancel: intl.formatMessage(messages.no),
          onConfirm: () => {
            apiLeaveChatRoom(roomId)
              .then(() => {
                void dispatch(fetchChatUnreadCount());
                onLeft();
                return null;
              })
              .catch((error: unknown) => {
                dispatch(showAlertForError(error));
              });
          },
        },
      }),
    );
  }, [dispatch, intl, onLeft, roomId]);

  const title = roomTitle(room, me) || intl.formatMessage(messages.empty);

  return (
    <>
      <div className='community-chat__header community-chat__header--bordered'>
        <button
          type='button'
          className='community-chat__icon-button community-chat__back-narrow'
          aria-label={intl.formatMessage(messages.back)}
          title={intl.formatMessage(messages.back)}
          onClick={onBack}
        >
          <ChatIcon name='back' />
        </button>
        <span className='community-chat__room-heading'>
          <b>{title}</b>
          <span>
            {/* 단체 방: "참여자 N명"을 눌러 지금 방에 있는 사람을 작은 팝업으로 본다(이름을 바꿀 수 있어 누가 있는지 알기 어렵다).
                1:1 방: 목록 없이 상대 @아이디만 보여 준다(운영 열람이면 두 사람 모두). */}
            {!room.group &&
              roomOthers(room, me)
                .map((account) => `@${account.acct}`)
                .join(', ')}
            {room.group && (
              <span className='community-chat__members-wrap' ref={membersRef}>
                <button
                  type='button'
                  className='community-chat__members-toggle'
                  aria-expanded={membersOpen}
                  aria-haspopup='dialog'
                  onClick={toggleMembers}
                >
                  {intl.formatMessage(messages.members, {
                    count: room.accounts.length,
                  })}
                  <ChatIcon name='chevron' />
                </button>
                {membersOpen && (
                  <span className='community-chat__members' role='dialog'>
                    {room.accounts.map((account) => (
                      <Link
                        key={account.id}
                        to={`/@${account.acct}`}
                        className='community-chat__member'
                      >
                        <img src={account.avatar} alt='' />
                        <span className='community-chat__member-body'>
                          <b>
                            {nameOf(account)}
                            {account.id === me && (
                              <span className='community-chat__me-tag'>
                                {intl.formatMessage(messages.meTag)}
                              </span>
                            )}
                          </b>
                          <span>@{account.acct}</span>
                        </span>
                      </Link>
                    ))}
                  </span>
                )}
              </span>
            )}
            {!room.member && (
              <span className='community-chat__viewing'>
                <FormattedMessage
                  id='community.chat.viewing'
                  defaultMessage='Viewing with permission'
                />
              </span>
            )}
          </span>
        </span>
        {room.member && (
          <div className='community-chat__menu-wrap' ref={menuRef}>
            <button
              type='button'
              className='community-chat__icon-button'
              aria-label={intl.formatMessage(messages.menu)}
              title={intl.formatMessage(messages.menu)}
              aria-expanded={menuOpen}
              aria-haspopup='menu'
              onClick={toggleMenu}
            >
              <ChatIcon name='more' />
            </button>
            {menuOpen && (
              <div className='community-chat__menu' role='menu'>
                <button
                  type='button'
                  role='menuitem'
                  className='community-chat__menu-item'
                  onClick={handleLeave}
                >
                  <ChatIcon name='leave' />
                  {intl.formatMessage(messages.leave)}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div
        className='community-chat__messages'
        ref={scrollRef}
        onScroll={handleScroll}
      >
        {hasMore && (
          <button
            type='button'
            className='community-chat__older link-button'
            onClick={handleLoadOlder}
          >
            <FormattedMessage
              id='community.chat.load_older'
              defaultMessage='Load earlier messages'
            />
          </button>
        )}

        {list?.length === 0 && (
          <p className='community-chat__hint community-chat__hint--center community-chat__hint--grow'>
            <FormattedMessage
              id='community.chat.no_messages'
              defaultMessage='No messages yet.{br}Send the first one.'
              values={{ br: <br /> }}
            />
          </p>
        )}

        {list?.map((message, index) => {
          const mine = message.account.id === me;
          const continued = sameRun(list[index - 1], message);
          const showTime = !sameRun(message, list[index + 1]);
          let meta: string | null = null;

          // 카톡처럼 내 메시지에는 이름을 달지 않는다(참여하지 않은 방에 보내는 운영 계정만 표시).
          if (continued) {
            meta = null;
          } else if (!mine) {
            meta = nameOf(message.account);
          } else if (!room.member) {
            meta = intl.formatMessage(messages.meOperator);
          }

          return (
            <div
              key={message.id}
              className={classNames('community-chat__message', {
                'community-chat__message--mine': mine,
                'community-chat__message--continued': continued,
              })}
            >
              {/* 카톡처럼 상대 메시지 묶음의 첫 메시지에만 인장을 단다(이어진 메시지는 자리만 비워 줄을 맞춘다) */}
              {!mine && (
                <span className='community-chat__sender'>
                  {!continued && (
                    <Link to={`/@${message.account.acct}`}>
                      <img
                        src={message.account.avatar}
                        alt={nameOf(message.account)}
                      />
                    </Link>
                  )}
                </span>
              )}
              <span className='community-chat__body'>
                {meta && <span className='community-chat__meta'>{meta}</span>}
                <span className='community-chat__line'>
                  <span className='community-chat__bubble'>{message.text}</span>
                  <span className='community-chat__side'>
                    {!!message.unread_count && (
                      <span
                        className='community-chat__unread'
                        title={intl.formatMessage(messages.unreadCount, {
                          count: message.unread_count,
                        })}
                      >
                        {message.unread_count}
                      </span>
                    )}
                    {showTime && (
                      <time dateTime={message.created_at}>
                        {shortTime(intl, message.created_at)}
                      </time>
                    )}
                  </span>
                </span>
              </span>
            </div>
          );
        })}
      </div>

      {!room.member && (
        <p className='community-chat__hint community-chat__hint--band community-chat__hint--top'>
          <FormattedMessage
            id='community.chat.operator_hint'
            defaultMessage='You can send messages even if you are not a participant. Participants will see them under your name. Just viewing leaves no read mark.'
          />
        </p>
      )}

      <div className='community-chat__composer'>
        <textarea
          rows={1}
          aria-label={intl.formatMessage(messages.input)}
          placeholder={intl.formatMessage(messages.placeholder)}
          value={draft}
          maxLength={1000}
          onChange={handleDraft}
          onKeyDown={handleKeyDown}
        />
        <button
          type='button'
          className='community-chat__icon-button community-chat__icon-button--accent'
          aria-label={intl.formatMessage(messages.send)}
          title={intl.formatMessage(messages.send)}
          disabled={!draft.trim() || sending}
          onClick={handleSend}
        >
          <ChatIcon name='send' />
        </button>
      </div>
    </>
  );
};
