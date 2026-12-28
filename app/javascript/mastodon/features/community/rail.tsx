import { useCallback, useEffect } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';
import { NavLink, useHistory, useRouteMatch } from 'react-router-dom';

import type { Map as ImmutableMap } from 'immutable';

import { fetchFollowRequests } from 'mastodon/actions/accounts';
import { focusCompose } from 'mastodon/actions/compose';
import { Avatar } from 'mastodon/components/avatar';
import { getNavigationSkipLinkId } from 'mastodon/features/ui/components/skip_links';
import { useAccount } from 'mastodon/hooks/useAccount';
import { useIdentity } from 'mastodon/identity_context';
import { me } from 'mastodon/initial_state';
import { canManageCommunityGroups } from 'mastodon/permissions';
import { fetchChatUnreadCount } from 'mastodon/reducers/slices/chats';
import { selectUnreadNotificationGroupsCount } from 'mastodon/selectors/notifications';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { useOpenAccountSwitcher } from './account_switcher/use_open_account_switcher';

const messages = defineMessages({
  main: { id: 'navigation_bar.main', defaultMessage: 'Main' },
  logo: { id: 'community.rail.logo', defaultMessage: 'Go to home (logo)' },
  home: { id: 'tabs_bar.home', defaultMessage: 'Home' },
  search: { id: 'navigation_bar.search', defaultMessage: 'Search' },
  notifications: {
    id: 'tabs_bar.notifications',
    defaultMessage: 'Notifications',
  },
  notificationsCount: {
    id: 'community.rail.notifications_count',
    defaultMessage: 'Notifications ({count} unread)',
  },
  pendingMentions: {
    id: 'navigation_bar.pending_mentions',
    defaultMessage: 'Mentions to reply',
  },
  followRequests: {
    id: 'navigation_bar.follow_requests',
    defaultMessage: 'Follow requests',
  },
  followRequestsCount: {
    id: 'community.rail.follow_requests_count',
    defaultMessage: 'Follow requests ({count})',
  },
  chats: { id: 'community.chat.title', defaultMessage: 'Chats' },
  chatsCount: {
    id: 'community.rail.chats_count',
    defaultMessage: 'Chats ({count} with unread messages)',
  },
  groups: { id: 'community.groups.title', defaultMessage: 'Groups' },
  scheduled: {
    id: 'navigation_bar.scheduled_statuses',
    defaultMessage: 'Scheduled posts',
  },
  bookmarks: { id: 'navigation_bar.bookmarks', defaultMessage: 'Bookmarks' },
  profile: { id: 'community.rail.profile', defaultMessage: 'Profile' },
  preferences: {
    id: 'navigation_bar.preferences',
    defaultMessage: 'Preferences',
  },
  compose: { id: 'tabs_bar.publish', defaultMessage: 'New Post' },
  accounts: {
    id: 'community.accounts.title',
    defaultMessage: 'Switch accounts',
  },
});

// 시안(docs/design/Main.dc.html)의 아이콘을 그대로 쓴다. solid는 선택됐을 때 채운다.
const icons = {
  home: { solid: true, body: <path d='M3 11l9-8 9 8v10h-6v-6H9v6H3z' /> },
  search: {
    solid: false,
    body: (
      <>
        <circle cx='11' cy='11' r='7' />
        <path d='M16 16l5 5' />
      </>
    ),
  },
  notifications: {
    solid: true,
    body: <path d='M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4' />,
  },
  pendingMentions: {
    solid: false,
    body: <path d='M3 5h12v9H8l-5 4zM18 9h3v11l-4-3h-6' />,
  },
  followRequests: {
    solid: false,
    body: (
      <>
        <circle cx='10' cy='8' r='4' />
        <path d='M2 21c1-6 15-6 16 0M19 8v6M16 11h6' />
      </>
    ),
  },
  chats: {
    solid: false,
    body: (
      <>
        <rect x='3' y='5' width='18' height='14' rx='3' />
        <path d='M4 7l8 6 8-6' />
      </>
    ),
  },
  groups: {
    solid: false,
    body: (
      <>
        <circle cx='9' cy='8' r='3.5' />
        <path d='M2 20c1-5 12-5 14 0M17 5a3.5 3.5 0 010 7M18 14c3 .5 4 3 4 6' />
      </>
    ),
  },
  scheduled: {
    solid: false,
    body: (
      <>
        <rect x='3' y='5' width='18' height='16' rx='3' />
        <path d='M8 3v4M16 3v4M3 10h18M12 13v3l2 1' />
      </>
    ),
  },
  bookmarks: { solid: true, body: <path d='M6 4h12v17l-6-4-6 4z' /> },
  profile: {
    solid: true,
    body: (
      <>
        <circle cx='12' cy='8' r='4' />
        <path d='M4 21c1-6 15-6 16 0z' />
      </>
    ),
  },
  preferences: {
    solid: false,
    body: (
      <>
        <path d='M4 7h10M18 7h2M4 17h2M10 17h10' />
        <circle cx='16' cy='7' r='2' />
        <circle cx='8' cy='17' r='2' />
      </>
    ),
  },
} as const;

type IconName = keyof typeof icons;

const RailIcon: React.FC<{ name: IconName }> = ({ name }) => (
  <svg
    viewBox='0 0 24 24'
    aria-hidden='true'
    className={classNames('community-rail__icon', {
      'community-rail__icon--solid': icons[name].solid,
    })}
  >
    {icons[name].body}
  </svg>
);

const RailLink: React.FC<{
  to: string;
  icon: IconName;
  label: string;
  title?: string;
  exact?: boolean;
  isActive?: (match: unknown, location: { pathname: string }) => boolean;
  children?: React.ReactNode;
}> = ({ to, icon, label, title, exact, isActive, children }) => (
  <NavLink
    to={to}
    exact={exact}
    isActive={isActive}
    className='community-rail__item'
    activeClassName='community-rail__item--active'
    aria-label={label}
    title={title ?? label}
  >
    <RailIcon name={icon} />
    {children}
  </NavLink>
);

const isHomeActive = (_match: unknown, location: { pathname: string }) =>
  location.pathname === '/' || location.pathname.startsWith('/home');

// 마음 목록은 북마크 화면의 탭이라 북마크 메뉴를 선택된 것으로 본다.
const isBookmarksActive = (_match: unknown, location: { pathname: string }) =>
  location.pathname.startsWith('/bookmarks') ||
  location.pathname.startsWith('/favourites');

const useFollowRequestsCount = (signedIn: boolean) => {
  const dispatch = useAppDispatch();
  const count = useAppSelector(
    (state) =>
      (
        state.user_lists.getIn(['follow_requests', 'items']) as
          | ImmutableMap<string, unknown>
          | undefined
      )?.size ?? 0,
  );

  useEffect(() => {
    if (signedIn) {
      dispatch(fetchFollowRequests());
    }
  }, [dispatch, signedIn]);

  return count;
};

/**
 * 왼쪽 아이콘 메뉴. 순서는 CLAUDE.md "레이아웃"을 따른다.
 * 그룹은 그룹 관리 권한이 있을 때만 보인다.
 */
export const CommunityRail: React.FC = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const { signedIn, permissions } = useIdentity();
  const account = useAccount(me);
  const followRequestsCount = useFollowRequestsCount(signedIn);
  const unreadNotifications = useAppSelector(
    selectUnreadNotificationGroupsCount,
  );
  // 안 읽은 메시지가 있는 방 수(참여한 방만, 서버가 센다)
  const unreadChats = useAppSelector((state) => state.chats.unreadCount);
  const history = useHistory();
  const isChat = !!useRouteMatch('/chats');

  useEffect(() => {
    if (signedIn) {
      void dispatch(fetchChatUnreadCount());
    }
  }, [dispatch, signedIn]);

  // 채팅 화면에는 글쓰기 패널이 없어서 홈으로 가서 글쓰기 상자를 연다.
  const handleCompose = useCallback(() => {
    if (isChat) {
      history.push('/home');
    }
    dispatch(focusCompose());
  }, [dispatch, history, isChat]);

  const handleAccounts = useOpenAccountSwitcher();

  if (!signedIn) {
    return null;
  }

  return (
    <nav
      className='community-rail'
      aria-label={intl.formatMessage(messages.main)}
    >
      <NavLink
        to='/home'
        className='community-rail__logo'
        aria-label={intl.formatMessage(messages.logo)}
        id={getNavigationSkipLinkId()}
      />

      <RailLink
        to='/home'
        icon='home'
        label={intl.formatMessage(messages.home)}
        isActive={isHomeActive}
      />
      <RailLink
        to='/search'
        icon='search'
        label={intl.formatMessage(messages.search)}
      />
      <RailLink
        to='/notifications'
        icon='notifications'
        label={
          unreadNotifications > 0
            ? intl.formatMessage(messages.notificationsCount, {
                count: unreadNotifications,
              })
            : intl.formatMessage(messages.notifications)
        }
        title={intl.formatMessage(messages.notifications)}
      >
        {unreadNotifications > 0 && (
          <span className='community-rail__badge' aria-hidden='true'>
            {unreadNotifications > 99 ? '99+' : unreadNotifications}
          </span>
        )}
      </RailLink>
      <RailLink
        to='/pending_mentions'
        icon='pendingMentions'
        label={intl.formatMessage(messages.pendingMentions)}
      />

      {followRequestsCount > 0 && (
        <RailLink
          to='/follow_requests'
          icon='followRequests'
          label={intl.formatMessage(messages.followRequestsCount, {
            count: followRequestsCount,
          })}
          title={intl.formatMessage(messages.followRequests)}
        >
          <span className='community-rail__badge' aria-hidden='true'>
            {followRequestsCount}
          </span>
        </RailLink>
      )}

      <RailLink
        to='/chats'
        icon='chats'
        label={
          unreadChats > 0
            ? intl.formatMessage(messages.chatsCount, { count: unreadChats })
            : intl.formatMessage(messages.chats)
        }
        title={intl.formatMessage(messages.chats)}
      >
        {unreadChats > 0 && (
          <span className='community-rail__badge' aria-hidden='true'>
            {unreadChats > 99 ? '99+' : unreadChats}
          </span>
        )}
      </RailLink>

      {canManageCommunityGroups(permissions) && (
        <RailLink
          to='/groups'
          icon='groups'
          label={intl.formatMessage(messages.groups)}
        />
      )}

      <RailLink
        to='/scheduled'
        icon='scheduled'
        label={intl.formatMessage(messages.scheduled)}
      />
      <RailLink
        to='/bookmarks'
        icon='bookmarks'
        label={intl.formatMessage(messages.bookmarks)}
        isActive={isBookmarksActive}
      />

      {account && (
        <RailLink
          to={`/@${account.acct}`}
          icon='profile'
          label={intl.formatMessage(messages.profile)}
        />
      )}

      <a
        href='/settings/profile'
        className='community-rail__item'
        aria-label={intl.formatMessage(messages.preferences)}
        title={intl.formatMessage(messages.preferences)}
      >
        <RailIcon name='preferences' />
      </a>

      <button
        type='button'
        className='community-rail__compose'
        aria-label={intl.formatMessage(messages.compose)}
        title={intl.formatMessage(messages.compose)}
        onClick={handleCompose}
      >
        <svg viewBox='0 0 24 24' aria-hidden='true'>
          <path d='M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5M9 15l1-4 8-8 3 3-8 8z' />
        </svg>
      </button>

      <button
        type='button'
        className='community-rail__account'
        aria-label={intl.formatMessage(messages.accounts)}
        aria-haspopup='dialog'
        title={intl.formatMessage(messages.accounts)}
        onClick={handleAccounts}
      >
        <Avatar account={account} size={46} />
      </button>
    </nav>
  );
};
