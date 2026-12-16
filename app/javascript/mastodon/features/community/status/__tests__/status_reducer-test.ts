import type { Map as ImmutableMap } from 'immutable';
import { fromJS } from 'immutable';

import { followAccountSuccess } from '@/mastodon/actions/accounts_typed';
import { PIN_SUCCESS } from '@/mastodon/actions/interactions';
import reducer from '@/mastodon/reducers/statuses';

// 고정 글은 1개: 새로 고정하면 화면에 남은 내 예전 고정 글 표시도 풀린다.
it('unpins only my other posts when a post is pinned', () => {
  const state = fromJS({
    '1': { id: '1', account: 'me', pinned: true },
    '2': { id: '2', account: 'me', pinned: true },
    '3': { id: '3', account: 'other', pinned: true },
  }) as unknown as Parameters<typeof reducer>[0];

  const next = reducer(state, {
    type: PIN_SUCCESS,
    status: fromJS({ id: '2', account: { id: 'me' } }),
  }) as ImmutableMap<string, unknown>;

  expect(next.getIn(['1', 'pinned'])).toBe(false);
  expect(next.getIn(['2', 'pinned'])).toBe(true);
  expect(next.getIn(['3', 'pinned'])).toBe(true);
});

describe('permission note after following the author', () => {
  const state = fromJS({
    '1': {
      id: '1',
      account: 'c',
      visibility: 'private',
      viewed_by_permission: true,
    },
    '2': {
      id: '2',
      account: 'c',
      visibility: 'direct',
      viewed_by_permission: true,
    },
    '3': {
      id: '3',
      account: 'd',
      visibility: 'private',
      viewed_by_permission: true,
    },
  }) as unknown as Parameters<typeof reducer>[0];

  const follow = (following: boolean) =>
    reducer(
      state,
      followAccountSuccess({
        relationship: { id: 'c', following } as never,
        alreadyFollowing: false,
      }),
    ) as ImmutableMap<string, unknown>;

  it('is removed only from follower-only posts of that author', () => {
    const next = follow(true);

    expect(next.getIn(['1', 'viewed_by_permission'])).toBeUndefined();
    expect(next.getIn(['2', 'viewed_by_permission'])).toBe(true);
    expect(next.getIn(['3', 'viewed_by_permission'])).toBe(true);
  });

  it('stays while the follow request is waiting', () => {
    expect(follow(false).getIn(['1', 'viewed_by_permission'])).toBe(true);
  });
});
