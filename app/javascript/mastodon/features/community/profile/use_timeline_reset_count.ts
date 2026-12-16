import type { Map as ImmutableMap } from 'immutable';

import { useAppSelector } from '@/mastodon/store';

/**
 * 팔로우 상태가 서버에서 바뀌면 리듀서(reducers/timelines.js)가 그 계정의 목록을 비우고 이 값을 올린다.
 * 목록을 불러오는 effect의 의존성에 넣으면 그때 처음부터 다시 불러온다.
 */
export function useTimelineResetCount(key: string) {
  return useAppSelector(
    (state) =>
      (state.timelines as ImmutableMap<string, unknown>).getIn([
        key,
        'resetCount',
      ]) as number | undefined,
  );
}
