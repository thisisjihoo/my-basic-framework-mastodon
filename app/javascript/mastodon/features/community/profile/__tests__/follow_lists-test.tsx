import type { ComponentType } from 'react';

import { IntlProvider } from 'react-intl';

import { MemoryRouter, Route } from 'react-router';

import { fromJS } from 'immutable';
import { Provider } from 'react-redux';

import { act, fireEvent, render, screen } from '@testing-library/react';

import {
  fetchFollowersSuccess,
  fetchFollowingSuccess,
  fetchFollowRequestsSuccess,
  fetchRelationshipsSuccess,
} from '@/mastodon/actions/accounts';
import { importFetchedAccounts } from '@/mastodon/actions/importer';
import type { ApiAccountJSON } from '@/mastodon/api_types/accounts';
import FollowRequestsPage from '@/mastodon/features/follow_requests';
import Followers from '@/mastodon/features/followers';
import Following from '@/mastodon/features/following';
import { IdentityContext } from '@/mastodon/identity_context';
import { store } from '@/mastodon/store';
import {
  accountFactoryAPI,
  relationshipsFactoryAPI,
} from '@/testing/factories';

import { CommunityRail } from '../../rail';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('@/mastodon/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => ({ get, post }),
}));
vi.mock('@/mastodon/initial_state', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  me: '1',
}));
vi.mock('@/mastodon/features/ui/hooks/useBreakpoint', () => ({
  useBreakpoint: () => false,
}));
vi.mock('@/mastodon/components/scrollable_list', () => ({
  default: ({
    prepend,
    children,
    isLoading,
    emptyMessage,
  }: Record<string, React.ReactNode[]> & { isLoading: boolean }) => (
    <>
      {prepend}
      {children && [...children].length > 0
        ? children
        : isLoading
          ? 'loading'
          : emptyMessage}
    </>
  ),
}));

const FollowRequests = FollowRequestsPage as unknown as ComponentType<{
  params: object;
}>;
const dispatch = store.dispatch as (action: unknown) => unknown;

const importAccount = (data: Partial<ApiAccountJSON> & { id: string }) => {
  dispatch(importFetchedAccounts([accountFactoryAPI(data)]));
};

const show = (ui: React.ReactNode, path = '/@chara_a/followers') =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <IntlProvider locale='en' messages={{}}>
          <IdentityContext.Provider
            value={{
              signedIn: true,
              accountId: '1',
              disabledAccountId: undefined,
              permissions: 0,
            }}
          >
            <Route path={['/@:acct/followers', '/@:acct/following', '/']}>
              {ui}
            </Route>
          </IdentityContext.Provider>
        </IntlProvider>
      </MemoryRouter>
    </Provider>,
  );

const rows = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.community-account-row')].map(
    (row) => ({
      href: row.querySelector('a')?.getAttribute('href'),
      button: row.querySelector('.community-follow-button')?.textContent,
      locked: !!row.querySelector('[aria-label="Private account"]'),
    }),
  );

beforeEach(() => {
  get.mockReset().mockReturnValue(new Promise(() => undefined));
  post.mockReset();
  dispatch({ type: 'STORE_HYDRATE', state: fromJS({ meta: { me: '1' } }) });
  importAccount({ id: '1', acct: 'me' });
  importAccount({ id: '2', acct: 'chara_a', display_name: 'A' });
  importAccount({ id: '3', acct: 'chara_b', display_name: 'B', locked: true });
  importAccount({ id: '4', acct: 'chara_c', display_name: 'C' });
  dispatch(
    fetchRelationshipsSuccess({
      relationships: [
        relationshipsFactoryAPI({ id: '2', following: true }),
        relationshipsFactoryAPI({ id: '3', requested: true }),
        relationshipsFactoryAPI({ id: '4', following: true }),
      ],
    }),
  );
});

describe('팔로워/팔로잉 목록', () => {
  it('아이디·탭·상태 버튼을 보여 주고 나 자신에게는 버튼이 없다', () => {
    dispatch(
      fetchFollowersSuccess('2', [{ id: '1' }, { id: '3' }, { id: '4' }], null),
    );
    const { container } = show(<Followers />);

    expect(
      container.querySelector('.community-profile-head__count')?.textContent,
    ).toBe('@chara_a');
    expect(
      [...container.querySelectorAll('.community-profile-tabs a')].map(
        (tab) => [tab.textContent, tab.classList.contains('active')],
      ),
    ).toEqual([
      ['Followers', true],
      ['Following', false],
    ]);
    expect(rows(container)).toEqual([
      { href: '/@me', button: undefined, locked: false },
      { href: '/@chara_b', button: 'Pending', locked: true },
      { href: '/@chara_c', button: 'Following', locked: false },
    ]);
  });

  it.each([
    ['팔로워', Followers, fetchFollowersSuccess, 'followers'],
    ['팔로잉', Following, fetchFollowingSuccess, 'following'],
  ] as const)('%s 목록이 비면 빈 문구가 나온다', (_, List, success, path) => {
    dispatch(success('3', [], null));
    const { container } = show(<List />, `/@chara_b/${path}`);

    expect(rows(container)).toEqual([]);
    expect(screen.getByText('No one here yet.')).toBeTruthy();
  });

  it.each([
    ['팔로워', Followers, fetchFollowersSuccess, 'followers'],
    ['팔로잉', Following, fetchFollowingSuccess, 'following'],
  ] as const)(
    '%s 목록을 열 때마다 한 번씩 다시 불러오고, 그동안 받은 목록을 보여 준다',
    async (_, List, success, path) => {
      const url = `/api/v1/accounts/3/${path}`;
      const calls = () => get.mock.calls.filter(([to]) => to === url).length;
      dispatch(success('3', [{ id: '2' }], null));
      let finish: (value: object) => void = () => undefined;
      get.mockImplementation((to: string) =>
        to === url
          ? new Promise((resolve) => {
              finish = resolve;
            })
          : new Promise(() => undefined),
      );

      const first = show(<List />, `/@chara_b/${path}`);
      expect(calls()).toBe(1);
      expect(rows(first.container).map(({ href }) => href)).toEqual([
        '/@chara_a',
      ]);

      await act(async () => {
        finish({
          data: [
            accountFactoryAPI({ id: '4', acct: 'chara_c' }),
            accountFactoryAPI({ id: '2', acct: 'chara_a' }),
          ],
          headers: {},
        });
        await new Promise((resolve) => setTimeout(resolve));
      });
      expect(rows(first.container).map(({ href }) => href)).toEqual([
        '/@chara_c',
        '/@chara_a',
      ]);
      expect(calls()).toBe(1);

      first.unmount();
      show(<List />, `/@chara_b/${path}`);
      expect(calls()).toBe(2);
    },
  );

  it('처음 불러오는 동안에는 빈 문구를 보여 주지 않는다', () => {
    importAccount({ id: '7', acct: 'new' });
    show(<Followers />, '/@new/followers');

    expect(screen.getByText('loading')).toBeTruthy();
    expect(screen.queryByText('No one here yet.')).toBeNull();
  });

  it('목록을 숨긴 계정은 숨겼다고 알려 준다', () => {
    importAccount({ id: '5', acct: 'hidden', hide_collections: true });
    dispatch(fetchFollowingSuccess('5', [], null));
    show(<Following />, '/@hidden/following');

    expect(screen.queryByText('No one here yet.')).toBeNull();
    expect(
      screen.getByText(/chosen to not make this information available/),
    ).toBeTruthy();
  });

  it('소개를 링크나 위험한 태그 없이 한 줄로 보여 준다', () => {
    importAccount({
      id: '6',
      acct: 'chara_d',
      note:
        '<p>first<br>second &lt;b&gt;</p><p><a href="https://example.com" onclick="alert(1)">link</a></p>' +
        '<script>alert(1)</script><img src="x" onerror="alert(1)"><iframe src="https://example.com"></iframe>',
    });
    dispatch(fetchFollowersSuccess('2', [{ id: '6' }], null));
    const { container } = show(<Followers />);
    const bio = container.querySelector(
      'a[href="/@chara_d"] .community-account-row__bio',
    );

    expect(bio?.textContent.replace(/\s+/g, ' ').trim()).toBe(
      'first second <b> link',
    );
    expect(bio?.querySelector('a, p, br, script, iframe, b')).toBeNull();
    expect(bio?.innerHTML).not.toMatch(/onerror|onclick|alert/);
  });
});

describe('팔로우 요청 화면', () => {
  const requests = (...ids: string[]) =>
    dispatch(
      fetchFollowRequestsSuccess(
        ids.map((id) => ({ id })),
        null,
      ),
    );

  it('요청이 없으면 빈 문구가 나온다', async () => {
    get.mockResolvedValue({ data: [], headers: {} });
    show(<FollowRequests params={{}} />, '/');

    expect(await screen.findByText('No pending follow requests.')).toBeTruthy();
  });

  it('처리하는 동안 버튼을 막고, 끝나면 줄과 배지 숫자가 줄어든다', async () => {
    let finish: (value: object) => void = () => undefined;
    post.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    requests('3', '4');
    show(
      <>
        <CommunityRail />
        <FollowRequests params={{}} />
      </>,
      '/',
    );
    const accept = () =>
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Accept request from B',
      });

    expect(
      screen.getByRole('link', { name: 'Follow requests (2)' }),
    ).toBeTruthy();

    fireEvent.click(accept());
    expect(accept().disabled).toBe(true);
    fireEvent.click(
      screen.getByRole('button', { name: 'Reject request from B' }),
    );
    expect(post).toHaveBeenCalledOnce();

    await act(async () => {
      finish({ data: {} });
      await Promise.resolve();
    });
    expect(screen.queryByRole('button', { name: /request from B/ })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Reject request from C' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Follow requests (1)' }),
    ).toBeTruthy();
  });

  it('실패하면 다시 누를 수 있다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    post.mockRejectedValue(new Error('fail'));
    requests('3');
    show(<FollowRequests params={{}} />, '/');
    const reject = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Reject request from B',
    });

    fireEvent.click(reject);
    expect(reject.disabled).toBe(true);
    await vi.waitFor(() => {
      expect(reject.disabled).toBe(false);
    });
  });
});
