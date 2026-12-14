import { IntlProvider } from 'react-intl';

import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { Router } from '@/mastodon/components/router';
import { useIdentity } from 'mastodon/identity_context';
import { useAppSelector } from 'mastodon/store';

import { CommunityRail } from '../rail';

vi.mock('mastodon/store', () => ({
  useAppSelector: vi.fn(),
  useAppDispatch: () => vi.fn(),
}));

vi.mock('mastodon/identity_context', () => ({
  useIdentity: vi.fn(),
}));

vi.mock('mastodon/hooks/useAccount', () => ({
  useAccount: () => ({ acct: 'admin' }),
}));

const setFollowRequests = (count: number) => {
  vi.mocked(useAppSelector).mockReturnValue(count);
};

const setSignedIn = (signedIn: boolean) => {
  vi.mocked(useIdentity).mockReturnValue({
    signedIn,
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
    ).toBe('/settings/preferences');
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

  it('renders nothing when signed out', () => {
    setSignedIn(false);
    const { container } = renderRail();

    expect(container.innerHTML).toBe('');
  });
});
