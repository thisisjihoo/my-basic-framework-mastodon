import { IntlProvider } from 'react-intl';

import { MemoryRouter } from 'react-router';

import type { List as ImmutableList, Map as ImmutableMap } from 'immutable';
import { Provider } from 'react-redux';

import { act, render } from '@testing-library/react';

import {
  blockAccount,
  fetchRelationshipsSuccess,
  followAccount,
  unfollowAccount,
} from '@/mastodon/actions/accounts';
import { importFetchedAccounts } from '@/mastodon/actions/importer';
import {
  expandAccountMediaTimeline,
  TIMELINE_CLEAR,
} from '@/mastodon/actions/timelines';
import { expandTimelineByKey } from '@/mastodon/actions/timelines_typed';
import type { ApiRelationshipJSON } from '@/mastodon/api_types/relationships';
import { AccountGallery } from '@/mastodon/features/account_gallery';
import { store } from '@/mastodon/store';
import {
  accountFactoryAPI,
  relationshipsFactoryAPI,
  statusFactoryAPI,
} from '@/testing/factories';

import { ProfileColumnHeader } from '../profile_column_header';
import { useTimelineResetCount } from '../use_timeline_reset_count';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('@/mastodon/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => ({ get, post }),
  getLinks: () => ({ refs: [] }),
}));
vi.mock('@/mastodon/initial_state', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  me: '1',
}));
vi.mock('@/mastodon/components/column_header', () => ({
  ColumnHeader: () => null,
}));
vi.mock('@/mastodon/components/column_back_button', () => ({
  ColumnBackButton: () => null,
}));

vi.mock('@/mastodon/components/account_header', () => ({
  AccountHeader: () => null,
}));
vi.mock('@/mastodon/components/scrollable_list', () => ({
  default: () => null,
}));
vi.mock('@/mastodon/hooks/useAccountId', () => ({
  useAccountId: () => '2',
  useCurrentAccountId: () => '1',
}));

const dispatch = store.dispatch as (action: unknown) => unknown;
const timelines = () =>
  store.getState().timelines as unknown as ImmutableMap<string, unknown>;

const POSTS = 'account:2:11001';
const PINNED = 'account:2:1101';
const MEDIA = 'account:2:media';
const OTHER = 'account:20:11001';

const items = (key: string) =>
  (timelines().getIn([key, 'items']) as ImmutableList<string>).toArray();
const flush = () => new Promise((resolve) => setTimeout(resolve));

const relationship = (attributes: Partial<ApiRelationshipJSON>) =>
  relationshipsFactoryAPI({ ...attributes, id: '2' });
const know = (attributes: Partial<ApiRelationshipJSON>) =>
  dispatch(
    fetchRelationshipsSuccess({ relationships: [relationship(attributes)] }),
  );

// 글 하나가 든 목록 네 개를 받아 둔다.
const load = async () => {
  get.mockResolvedValue({ data: [statusFactoryAPI({ id: '10' })] });
  dispatch(expandTimelineByKey({ key: POSTS }));
  dispatch(expandTimelineByKey({ key: PINNED }));
  dispatch(expandAccountMediaTimeline('2'));
  dispatch(expandTimelineByKey({ key: OTHER }));
  await flush();
  get.mockClear();
};

const lists = () => [POSTS, PINNED, MEDIA, OTHER].map(items);
const KEPT = [['10'], ['10'], ['10'], ['10']];
const RESET = [[], [], [], ['10']];

const respond = async (
  action: unknown,
  after: Partial<ApiRelationshipJSON>,
) => {
  post.mockResolvedValueOnce({ data: relationship(after) });
  dispatch(action);
  await flush();
};

beforeEach(async () => {
  get.mockReset();
  post.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  for (const key of [POSTS, PINNED, MEDIA, OTHER]) {
    dispatch({ type: TIMELINE_CLEAR, timeline: key });
  }
  dispatch(importFetchedAccounts([accountFactoryAPI({ id: '2', acct: 'a' })]));
  know({});
  await load();
});

describe('팔로우 상태가 바뀌었을 때 프로필 목록', () => {
  it('서버가 답한 뒤에만 그 계정의 목록을 모두 비운다', async () => {
    let respondNow: (value: unknown) => void = () => undefined;
    post.mockReturnValueOnce(
      new Promise((resolve) => {
        respondNow = resolve;
      }),
    );
    dispatch(followAccount('2'));
    await flush();
    expect(store.getState().relationships.get('2')?.following).toBe(true);
    expect(lists()).toEqual(KEPT);

    respondNow({ data: relationship({ following: true }) });
    await flush();
    expect(lists()).toEqual(RESET);
  });

  it('비운 목록은 다음에 열 때 처음부터 받는다', async () => {
    dispatch(expandTimelineByKey({ key: POSTS }));
    expect(get).toHaveBeenLastCalledWith('/api/v1/accounts/2/statuses', {
      params: { exclude_mentions: true, since_id: '10' },
    });
    await flush();

    await respond(followAccount('2'), { following: true });
    dispatch(expandTimelineByKey({ key: POSTS }));
    expect(get).toHaveBeenLastCalledWith('/api/v1/accounts/2/statuses', {
      params: { exclude_mentions: true },
    });
    await flush();
  });

  it('팔로우를 끊거나 차단해도 비운다', async () => {
    know({ following: true });
    await respond(unfollowAccount('2'), {});
    expect(lists()).toEqual(RESET);

    await load();
    await respond(blockAccount('2'), { blocking: true });
    expect(lists()).toEqual(RESET);
  });

  it('요청만 보냄, 요청 취소, 알림 켜기, 실패에서는 비우지 않는다', async () => {
    await respond(followAccount('2'), { requested: true });
    await respond(unfollowAccount('2'), {});
    know({ requested: true });
    await respond(followAccount('2', { notify: true }), { requested: true });

    // 관계만 바꾼다(followChangedIds 없음)
    know({ following: true });
    await respond(followAccount('2', { notify: true }), { following: true });

    know({});
    post.mockRejectedValueOnce(new Error('fail'));
    dispatch(followAccount('2'));
    await flush();

    expect(lists()).toEqual(KEPT);
  });

  it('비우기 전에 보낸 요청의 늦은 응답은 버린다', async () => {
    let respondNow: (value: unknown) => void = () => undefined;
    get.mockReturnValueOnce(
      new Promise((resolve) => {
        respondNow = resolve;
      }),
    );
    dispatch(expandTimelineByKey({ key: POSTS }));
    await respond(followAccount('2'), { following: true });

    get.mockResolvedValueOnce({
      data: ['30', '20', '10'].map((id) => statusFactoryAPI({ id })),
    });
    dispatch(expandTimelineByKey({ key: POSTS }));
    await flush();
    // 팔로우 전이라 팔로워 전용 글(20)이 빠진 응답
    respondNow({ data: ['30', '10'].map((id) => statusFactoryAPI({ id })) });
    await flush();

    expect(items(POSTS)).toEqual(['30', '20', '10']);
  });

  it('열려 있는 화면은 비워진 것을 알게 된다', async () => {
    const seen: (number | undefined)[] = [];
    const Probe = () => {
      seen.push(useTimelineResetCount(POSTS));
      return null;
    };
    render(
      <Provider store={store}>
        <Probe />
      </Provider>,
    );
    await act(() => respond(followAccount('2'), { following: true }));
    expect(seen).toEqual([undefined, 1]);

    await act(() => respond(unfollowAccount('2'), {}));
    expect(seen).toEqual([undefined, 1, 2]);
  });
});

it('열려 있는 미디어 탭은 처음부터 다시 받는다', async () => {
  render(
    <Provider store={store}>
      <IntlProvider locale='en'>
        <MemoryRouter>
          <AccountGallery multiColumn={false} />
        </MemoryRouter>
      </IntlProvider>
    </Provider>,
  );
  await act(flush);
  get.mockClear();

  await act(() => respond(followAccount('2'), { following: true }));
  expect(get.mock.calls).toEqual([
    [
      '/api/v1/accounts/2/statuses',
      {
        params: {
          exclude_replies: false,
          limit: 40,
          max_id: undefined,
          only_media: true,
        },
      },
    ],
  ]);
});

describe('프로필을 열 때 대기 중인 요청 다시 확인', () => {
  const open = () =>
    render(
      <Provider store={store}>
        <IntlProvider locale='en'>
          <MemoryRouter>
            <ProfileColumnHeader accountId='2' />
          </MemoryRouter>
        </IntlProvider>
      </Provider>,
    );
  const wait = () => act(() => vi.advanceTimersByTimeAsync(5000));
  const relationshipCalls = () =>
    get.mock.calls.filter(([path]) =>
      String(path).startsWith('/api/v1/accounts/relationships'),
    ).length;

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('수락됐으면 팔로잉으로 바꾸고 목록을 비운다', async () => {
    know({ requested: true });
    get.mockResolvedValue({ data: [relationship({ following: true })] });
    open();
    await wait();

    expect(relationshipCalls()).toBe(1);
    expect(store.getState().relationships.get('2')).toMatchObject({
      following: true,
      requested: false,
    });
    expect(lists()).toEqual(RESET);
  });

  it('아직 대기 중이면 한 번만 확인하고 목록은 그대로 둔다', async () => {
    know({ requested: true });
    get.mockResolvedValue({ data: [relationship({ requested: true })] });
    open();
    await wait();
    await wait();

    expect(relationshipCalls()).toBe(1);
    expect(lists()).toEqual(KEPT);
  });

  it('대기 중이 아니면 다시 확인하지 않는다', async () => {
    know({ following: true });
    open();
    await wait();

    expect(relationshipCalls()).toBe(0);
  });
});
