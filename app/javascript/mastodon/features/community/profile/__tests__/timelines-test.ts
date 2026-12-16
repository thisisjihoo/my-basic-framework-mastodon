import type { Map as ImmutableMap } from 'immutable';
import { fromJS } from 'immutable';

import {
  TIMELINE_UPDATE,
  updateHomePublicTimeline,
} from '@/mastodon/actions/timelines';
import {
  expandTimelineByKey,
  insertStatusIntoAccountTimelines,
  parseTimelineKey,
  timelineDeleteStatus,
  timelineKey,
} from '@/mastodon/actions/timelines_typed';
import type { ApiStatusJSON } from '@/mastodon/api_types/statuses';
import { statusFactoryAPI } from '@/testing/factories';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/mastodon/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => ({ get }),
  getLinks: () => ({ refs: [] }),
}));

const POSTS = 'account:1:11001';
const REPLIES = 'account:1:1100';

type Action = { type?: string; timeline?: string } | ((...args: never) => void);

// 실제 thunk를 실행하며 나온 동작만 모은다.
const run = (
  thunk: unknown,
  timelines: Record<string, { items: string[] }>,
) => {
  const actions: Exclude<Action, (...args: never) => void>[] = [];
  const root = fromJS({
    meta: { me: '1' },
    timelines,
    statuses: {},
  }) as ImmutableMap<string, unknown>;
  const getState = () => ({
    meta: root.get('meta'),
    timelines: root.get('timelines'),
    hasIn: (path: string[]) => root.hasIn(path),
    getIn: (path: string[], fallback?: unknown) => root.getIn(path, fallback),
  });
  const dispatch = (action: Action): unknown => {
    if (typeof action === 'function') {
      return (action as (...args: unknown[]) => unknown)(dispatch, getState);
    }
    actions.push(action);
    return action;
  };
  dispatch(thunk as Action);
  return actions;
};

const post = (options: Partial<ApiStatusJSON> = {}) =>
  statusFactoryAPI({ id: '50', ...options });

const updated = (status: ApiStatusJSON, items = ['10']) =>
  run(insertStatusIntoAccountTimelines(status), {
    [POSTS]: { items },
    [REPLIES]: { items },
  })
    .filter((action) => action.type === TIMELINE_UPDATE)
    .map((action) => action.timeline);

const mention = { id: '2', username: 'b', acct: 'b', url: '' };

describe('프로필 타임라인 키', () => {
  it('게시물 탭은 다섯 번째 자리로 구분하고 되돌려 읽을 수 있다', () => {
    const params = {
      type: 'account',
      userId: '1',
      boosts: true,
      replies: true,
      withoutMentions: true,
    } as const;

    expect(timelineKey(params)).toBe(POSTS);
    expect(parseTimelineKey(POSTS)).toMatchObject(params);
    expect(timelineKey({ ...params, withoutMentions: false })).toBe(REPLIES);
    expect(parseTimelineKey(REPLIES)).not.toHaveProperty('withoutMentions');
  });

  it('해시태그와 함께 써도 해시태그를 잃지 않는다', () => {
    expect(parseTimelineKey(`${POSTS}:nature`)).toMatchObject({
      withoutMentions: true,
      tagged: 'nature',
    });
  });

  it('게시물 탭만 서버에 exclude_mentions를 보낸다', () => {
    get.mockResolvedValue({ data: [], status: 200 });

    run(expandTimelineByKey({ key: POSTS }), {});
    expect(get).toHaveBeenLastCalledWith('/api/v1/accounts/1/statuses', {
      params: { exclude_mentions: true },
    });

    run(expandTimelineByKey({ key: REPLIES }), {});
    expect(get).toHaveBeenLastCalledWith('/api/v1/accounts/1/statuses', {
      params: {},
    });
  });
});

describe('내가 쓴 글을 프로필 목록에 넣기', () => {
  it('멘션 없는 글은 게시물 탭과 답글 탭에 넣는다', () => {
    expect(updated(post())).toEqual([POSTS, REPLIES]);
  });

  it('멘션한 글과 남에게 단 답글은 답글 탭에만 넣는다', () => {
    expect(updated(post({ mentions: [mention] }))).toEqual([REPLIES]);
    expect(
      updated(post({ in_reply_to_id: '9', in_reply_to_account_id: '2' })),
    ).toEqual([REPLIES]);
  });

  it('인용한 글은 본문에서 멘션하지 않았으면 게시물 탭에도 넣는다', () => {
    const quote = {
      state: 'accepted',
      quoted_status: statusFactoryAPI({ id: '9' }),
    } as ApiStatusJSON['quote'];

    expect(updated(post({ quote }))).toEqual([POSTS, REPLIES]);
    expect(updated(post({ quote, mentions: [mention] }))).toEqual([REPLIES]);
  });

  it('다이렉트 메시지는 멘션이 없어도 게시물 탭에 넣지 않는다', () => {
    expect(updated(post({ visibility: 'direct' }))).toEqual([REPLIES]);
  });

  it('내 글에 이어 쓴 글은 게시물 탭에도 넣는다', () => {
    const status = post({ in_reply_to_id: '9' });
    status.in_reply_to_account_id = status.account.id;

    expect(updated(status)).toEqual([POSTS, REPLIES]);
  });

  it('수정하면서 멘션을 넣은 글은 게시물 탭에서 뺀다', () => {
    const actions = run(
      insertStatusIntoAccountTimelines(post({ mentions: [mention] })),
      { [POSTS]: { items: ['50', '10'] } },
    );

    expect(actions).toEqual([
      timelineDeleteStatus({ statusId: '50', timelineKey: POSTS }),
    ]);
  });

  describe('수정한 글', () => {
    const TAGGED = 'account:1:1000:cat';
    const keys = [POSTS, REPLIES, TAGGED];
    const tags = [{ name: 'cat', url: '' }] as ApiStatusJSON['tags'];
    const inserted = (items: string[]) =>
      run(
        insertStatusIntoAccountTimelines(post({ tags })),
        Object.fromEntries(keys.map((key) => [key, { items }])),
      )
        .filter((action) => action.type === TIMELINE_UPDATE)
        .map((action) => action.timeline);

    it('목록의 가장 새 글보다 오래됐으면 어느 목록에도 끼어들지 않는다', () => {
      expect(inserted(['60', '40'])).toEqual([]);
    });

    it('새 글, 이미 맨 위에 있는 글, 빈 목록은 그대로 넣는다', () => {
      expect(inserted(['40'])).toEqual(keys);
      expect(inserted(['50', '40'])).toEqual(keys);
      expect(inserted([])).toEqual(keys);
    });
  });
});

describe('실시간으로 받은 글을 퍼블릭 탭에 넣기', () => {
  const received = (status: ApiStatusJSON) =>
    run(updateHomePublicTimeline(status), {
      home_public: { items: ['10'] },
    }).some((action) => action.type === TIMELINE_UPDATE);

  it('인용한 글은 넣고, 멘션한 글과 다이렉트 메시지는 넣지 않는다', () => {
    const quote = {
      state: 'accepted',
      quoted_status: statusFactoryAPI({ id: '9' }),
    } as ApiStatusJSON['quote'];

    expect(received(post({ quote }))).toBe(true);
    expect(received(post({ quote, mentions: [mention] }))).toBe(false);
    expect(received(post({ visibility: 'direct' }))).toBe(false);
  });

  it('부스트는 원글의 멘션으로 판단한다', () => {
    const reblog = (original: ApiStatusJSON) => post({ reblog: original });

    expect(received(reblog(post({ id: '9' })))).toBe(true);
    expect(received(reblog(post({ id: '9', mentions: [mention] })))).toBe(
      false,
    );
  });
});
