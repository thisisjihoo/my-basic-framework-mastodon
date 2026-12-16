import { useEffect, useRef } from 'react';

import type { Map as ImmutableMap } from 'immutable';

import { clearTimeline } from '@/mastodon/actions/timelines';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';
import { createAppThunk } from '@/mastodon/store/typed_functions';

const clearAccountTimelines = createAppThunk(
  (accountId: string, { dispatch, getState }) => {
    (getState().timelines as ImmutableMap<string, unknown>).forEach(
      (_, key) => {
        if (key.startsWith(`account:${accountId}:`)) {
          dispatch(clearTimeline(key));
        }
      },
    );
  },
);

/**
 * 팔로우를 시작하거나 끊으면 볼 수 있는 글의 범위가 달라진다(기본 공개 범위가 팔로워 전용).
 * 목록은 새 글만 이어 받으므로, 그때는 비우고 처음부터 다시 불러온다.
 */
export function useReloadOnFollowChange(
  accountId: string | null | undefined,
  reload: () => void,
) {
  const dispatch = useAppDispatch();
  const following = useAppSelector((state) =>
    accountId ? state.relationships.get(accountId)?.following : undefined,
  );
  const previous = useRef(following);

  useEffect(() => {
    const before = previous.current;
    previous.current = following;

    if (
      !accountId ||
      before === undefined ||
      following === undefined ||
      before === following
    ) {
      return;
    }

    dispatch(clearAccountTimelines(accountId));
    reload();
  }, [accountId, dispatch, following, reload]);
}
