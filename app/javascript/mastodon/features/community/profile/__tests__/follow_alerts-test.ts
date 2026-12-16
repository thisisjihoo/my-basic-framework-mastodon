import type { Map as ImmutableMap, List as ImmutableList } from 'immutable';

import {
  authorizeFollowRequest,
  fetchFollowRequestsSuccess,
  fetchRelationshipsSuccess,
  followAccount,
  rejectFollowRequest,
  unfollowAccount,
} from '@/mastodon/actions/accounts';
import { clearAlerts } from '@/mastodon/actions/alerts';
import { importFetchedAccounts } from '@/mastodon/actions/importer';
import type { ApiRelationshipJSON } from '@/mastodon/api_types/relationships';
import { store } from '@/mastodon/store';
import {
  accountFactoryAPI,
  relationshipsFactoryAPI,
} from '@/testing/factories';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock('@/mastodon/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => ({ post }),
}));
vi.mock('@/mastodon/initial_state', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  me: '1',
}));

const dispatch = store.dispatch as (action: unknown) => unknown;

const alerts = () =>
  store.getState().alerts.map(({ message, values }) => ({
    id: typeof message === 'string' ? message : message.id,
    acct: values?.acct,
  }));

const requestIds = () =>
  (
    store.getState().user_lists as unknown as ImmutableMap<string, unknown>
  ).getIn(['follow_requests', 'items']) as ImmutableList<string>;

const SENT = [{ id: 'community.follow_request.sent', acct: 'chara_a' }];
const ERROR = [{ id: 'alert.unexpected.message', acct: undefined }];

beforeEach(() => {
  post.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  dispatch(clearAlerts());
  dispatch(
    importFetchedAccounts([
      accountFactoryAPI({ id: '1', acct: 'me' }),
      accountFactoryAPI({ id: '2', acct: 'chara_a', locked: true }),
      accountFactoryAPI({ id: '3', acct: 'chara_b' }),
    ]),
  );
});

describe('팔로우 요청을 보냈을 때의 안내', () => {
  const follow = async (
    before: Partial<ApiRelationshipJSON>,
    after: Partial<ApiRelationshipJSON> | Error,
    options?: object,
  ) => {
    dispatch(
      fetchRelationshipsSuccess({
        relationships: [relationshipsFactoryAPI({ ...before, id: '2' })],
      }),
    );
    if (after instanceof Error) {
      post.mockRejectedValue(after);
    } else {
      post.mockResolvedValue({
        data: relationshipsFactoryAPI({ ...after, id: '2' }),
      });
    }
    dispatch(options ? followAccount('2', options) : followAccount('2'));
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledOnce();
    });
    await new Promise((resolve) => setTimeout(resolve));
    return alerts();
  };

  it('서버가 대기 중이라고 답하면 한 번만 안내한다', async () => {
    expect(await follow({}, { requested: true })).toEqual(SENT);
  });

  it('바로 팔로우되면 안내하지 않는다', async () => {
    // 화면에 남은 계정 정보는 비공개여도 서버 응답을 따른다.
    expect(await follow({}, { following: true })).toEqual([]);
  });

  it('알림 켜기와 부스트 설정 변경에서는 안내하지 않는다', async () => {
    expect(
      await follow({ requested: true }, { requested: true }, { notify: true }),
    ).toEqual([]);
    post.mockClear();
    expect(
      await follow(
        { following: true },
        { following: true },
        { reblogs: false },
      ),
    ).toEqual([]);
  });

  it('실패하면 공통 오류 안내만 나온다', async () => {
    expect(await follow({}, new Error('fail'))).toEqual(ERROR);
  });
});

describe('화면에 보이는 팔로워 수', () => {
  // [상대의 팔로워 수, 나의 팔로잉 수]
  const counts = () =>
    ['2', '1'].map((id, index) =>
      store
        .getState()
        .accounts.getIn([id, index ? 'following_count' : 'followers_count']),
    );

  const run = async (action: unknown, after: Partial<ApiRelationshipJSON>) => {
    post.mockResolvedValueOnce({
      data: relationshipsFactoryAPI({ ...after, id: '2' }),
    });
    dispatch(action);
    await new Promise((resolve) => setTimeout(resolve));
    return counts();
  };

  beforeEach(() => {
    dispatch(
      importFetchedAccounts([
        accountFactoryAPI({ id: '1', acct: 'me', following_count: 5 }),
        accountFactoryAPI({ id: '2', acct: 'chara_a', followers_count: 5 }),
      ]),
    );
    dispatch(
      fetchRelationshipsSuccess({
        relationships: [relationshipsFactoryAPI({ id: '2' })],
      }),
    );
  });

  it('요청을 보내거나 취소해도 그대로다', async () => {
    expect(await run(followAccount('2'), { requested: true })).toEqual([5, 5]);
    expect(
      await run(followAccount('2', { notify: true }), { requested: true }),
    ).toEqual([5, 5]);
    expect(await run(unfollowAccount('2'), {})).toEqual([5, 5]);
  });

  it('팔로우하면 한 번만 늘고, 끊으면 줄어든다', async () => {
    expect(await run(followAccount('2'), { following: true })).toEqual([6, 6]);
    expect(
      await run(followAccount('2', { notify: true }), { following: true }),
    ).toEqual([6, 6]);
    expect(await run(unfollowAccount('2'), {})).toEqual([5, 5]);
  });

  it('요청이 그사이 수락된 것을 알게 되면 늘어난다', async () => {
    await run(followAccount('2'), { requested: true });
    expect(
      await run(followAccount('2', { notify: true }), { following: true }),
    ).toEqual([6, 6]);
  });
});

describe('팔로우 요청 수락과 거절', () => {
  beforeEach(() => {
    dispatch(fetchFollowRequestsSuccess([{ id: '2' }, { id: '3' }], null));
  });

  it('성공하면 안내하고 배지가 세는 목록에서 뺀다', async () => {
    post.mockResolvedValue({ data: {} });

    await dispatch(authorizeFollowRequest('2'));
    expect(post).toHaveBeenLastCalledWith(
      '/api/v1/follow_requests/2/authorize',
    );
    expect(requestIds().toArray()).toEqual(['3']);

    await dispatch(rejectFollowRequest('3'));
    expect(post).toHaveBeenLastCalledWith('/api/v1/follow_requests/3/reject');
    expect(requestIds().size).toBe(0);

    expect(alerts()).toEqual([
      { id: 'community.follow_request.accepted', acct: 'chara_a' },
      { id: 'community.follow_request.rejected', acct: 'chara_b' },
    ]);
  });

  it.each([authorizeFollowRequest, rejectFollowRequest])(
    '실패하면 공통 오류 안내만 나오고 목록에 남는다',
    async (action) => {
      post.mockRejectedValue(new Error('fail'));

      await dispatch(action('2'));
      expect(alerts()).toEqual(ERROR);
      expect(requestIds().toArray()).toEqual(['2', '3']);
    },
  );
});
