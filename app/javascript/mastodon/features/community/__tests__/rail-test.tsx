import { IntlProvider } from 'react-intl';

import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { Router } from '@/mastodon/components/router';
import { useIdentity } from 'mastodon/identity_context';
import { selectUnreadNotificationGroupsCount } from 'mastodon/selectors/notifications';
import { useAppSelector } from 'mastodon/store';

import { CommunityRail } from '../rail';

vi.mock('mastodon/store', () => ({
  useAppSelector: vi.fn(),
  useAppDispatch: () => vi.fn(),
}));

vi.mock('mastodon/identity_context', () => ({
  useIdentity: vi.fn(),
}));

vi.mock('mastodon/selectors/notifications', () => ({
  selectUnreadNotificationGroupsCount: vi.fn(),
}));

vi.mock('mastodon/hooks/useAccount', () => ({
  useAccount: () => ({ acct: 'admin' }),
}));

let followRequests = 0;
let unreadNotifications = 0;
let unreadChats = 0;

const setFollowRequests = (count: number) => {
  followRequests = count;
};

const setUnreadNotifications = (count: number) => {
  unreadNotifications = count;
};

const setSignedIn = (signedIn: boolean, permissions = 0) => {
  vi.mocked(useIdentity).mockReturnValue({
    signedIn,
    permissions,
  } as ReturnType<typeof useIdentity>);
};

const renderRail = () =>
  render(
    <Router>
      <IntlProvider locale='en' messages={{}}>
        <CommunityRail />
      </IntlProvider>
    </Router>,
  );

describe('<CommunityRail />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSignedIn(true);
    setFollowRequests(0);
    setUnreadNotifications(0);
    unreadChats = 0;
    const state = {
      user_lists: { getIn: () => ({ size: followRequests }) },
      chats: { unreadCount: 0 },
    };
    vi.mocked(useAppSelector).mockImplementation((selector: unknown) => {
      if (selector === selectUnreadNotificationGroupsCount) {
        return unreadNotifications;
      }
      state.user_lists.getIn = () => ({ size: followRequests });
      state.chats.unreadCount = unreadChats;
      return (selector as (s: typeof state) => unknown)(state);
    });
  });

  it('shows the menu in the order from the design', () => {
    renderRail();

    const labels = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('aria-label'));

    expect(labels).toEqual([
      'Go to home (logo)',
      'Home',
      'Search',
      'Notifications',
      'Mentions to reply',
      'Chats',
      'Scheduled posts',
      'Bookmarks',
      'Profile',
      'Preferences',
    ]);
    expect(screen.getByRole('button', { name: 'New Post' })).toBeTruthy();
  });

  it('links the profile and settings items', () => {
    renderRail();

    expect(
      screen.getByRole('link', { name: 'Profile' }).getAttribute('href'),
    ).toBe('/@admin');
    expect(
      screen.getByRole('link', { name: 'Preferences' }).getAttribute('href'),
    ).toBe('/settings/profile');
  });

  it('hides follow requests when there are none', () => {
    renderRail();

    expect(screen.queryByRole('link', { name: /Follow requests/ })).toBeNull();
  });

  it('shows follow requests with a count badge after mentions', () => {
    setFollowRequests(3);
    renderRail();

    const link = screen.getByRole('link', { name: 'Follow requests (3)' });
    expect(link.getAttribute('href')).toBe('/follow_requests');
    expect(link.textContent).toBe('3');

    const labels = screen
      .getAllByRole('link')
      .map((item) => item.getAttribute('aria-label'));
    expect(labels.indexOf('Follow requests (3)')).toBe(
      labels.indexOf('Mentions to reply') + 1,
    );
  });

  it('shows an unread badge on notifications', () => {
    setUnreadNotifications(5);
    renderRail();

    const link = screen.getByRole('link', {
      name: 'Notifications (5 unread)',
    });
    expect(link.getAttribute('href')).toBe('/notifications');
    expect(link.textContent).toBe('5');
  });

  it('caps the notification badge at 99+', () => {
    setUnreadNotifications(150);
    renderRail();

    expect(
      screen.getByRole('link', { name: 'Notifications (150 unread)' })
        .textContent,
    ).toBe('99+');
  });

  it('renders nothing when signed out', () => {
    setSignedIn(false);
    const { container } = renderRail();

    expect(container.innerHTML).toBe('');
  });

  it('그룹 메뉴는 그룹 관리 권한이 있을 때만 보인다', () => {
    const { unmount } = renderRail();
    expect(screen.queryByRole('link', { name: 'Groups' })).toBeNull();
    unmount();

    setSignedIn(true, 0x20000000);
    renderRail();
    expect(screen.getByRole('link', { name: 'Groups' })).toBeTruthy();
  });

  it('채팅 메뉴에 안 읽은 메시지가 있는 방 수를 보여 준다', () => {
    unreadChats = 2;
    renderRail();

    const link = screen.getByRole('link', {
      name: 'Chats (2 with unread messages)',
    });
    expect(link.getAttribute('href')).toBe('/chats');
    expect(link.textContent).toBe('2');
  });
});
