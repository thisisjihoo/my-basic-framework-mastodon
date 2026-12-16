import { IntlProvider } from 'react-intl';

import { MemoryRouter } from 'react-router';

import { render, screen } from '@testing-library/react';

import { AccountTabs } from '@/mastodon/components/account_header/tabs';

const { account } = vi.hoisted(() => ({ account: { current: {} } }));

vi.mock('@/mastodon/hooks/useAccountId', () => ({ useAccountId: () => '2' }));
vi.mock('@/mastodon/hooks/useAccount', () => ({
  useAccount: () => account.current,
}));

const renderTabs = (path: string) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <IntlProvider locale='en' messages={{}}>
        <AccountTabs />
      </IntlProvider>
    </MemoryRouter>,
  );
  return screen.getAllByRole('link');
};

const active = (path: string) =>
  renderTabs(path)
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent);

describe('<AccountTabs />', () => {
  beforeEach(() => {
    account.current = { acct: 'a', show_media: true, show_featured: true };
  });

  it('게시물, 답글, 미디어만 있고 추천 탭은 없다', () => {
    const links = renderTabs('/@a');

    expect(
      links.map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Posts', '/@a'],
      ['Replies', '/@a/with_replies'],
      ['Media', '/@a/media'],
    ]);
  });

  it.each([
    ['/@a', 'Posts'],
    ['/@a/tagged/cat', 'Posts'],
    ['/@a/with_replies', 'Replies'],
    ['/@a/media', 'Media'],
  ])('%s에서는 %s 탭만 켜진다', (path, label) => {
    expect(active(path)).toEqual([label]);
  });

  it('미디어 탭을 끈 계정에는 미디어 탭이 없다', () => {
    account.current = { acct: 'a', show_media: false };

    expect(renderTabs('/@a').map((link) => link.textContent)).toEqual([
      'Posts',
      'Replies',
    ]);
  });
});
