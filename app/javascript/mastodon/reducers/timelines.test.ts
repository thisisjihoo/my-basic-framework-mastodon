import { fromJS, List as ImmutableList, Map as ImmutableMap } from 'immutable';

import { describe, expect, it } from 'vitest';

import { COMPOSE_SUBMIT_SUCCESS } from '../actions/compose';
import { FAVOURITE_SUCCESS } from '../actions/interactions';
import { PENDING_MENTIONS_TIMELINE_ID } from '../actions/timelines';

import timelines from './timelines';

type TimelinesState = ReturnType<typeof timelines>;
type Timeline = ReturnType<TimelinesState['get']>;

const timelineWith = (items: string[]) =>
  ImmutableMap({
    items: ImmutableList(items),
    pendingItems: ImmutableList<string>(),
  }) as unknown as Timeline;

const stateWith = (items: string[]) =>
  ImmutableMap({
    [PENDING_MENTIONS_TIMELINE_ID]: timelineWith(items),
    home: timelineWith(items),
  }) as unknown as TimelinesState;

const itemsOf = (state: TimelinesState, key: string) =>
  (state.getIn([key, 'items']) as ImmutableList<string>).toArray();

describe('답장할 멘션 목록', () => {
  it('마음을 누른 글을 목록에서 뺀다', () => {
    const state = timelines(stateWith(['3', '2', '1']), {
      type: FAVOURITE_SUCCESS,
      status: fromJS({ id: '2' }),
    });

    expect(itemsOf(state, PENDING_MENTIONS_TIMELINE_ID)).toEqual(['3', '1']);
    expect(itemsOf(state, 'home')).toEqual(['3', '2', '1']);
  });

  it('답글을 단 원글을 목록에서 뺀다', () => {
    const state = timelines(stateWith(['3', '2', '1']), {
      type: COMPOSE_SUBMIT_SUCCESS,
      status: { id: '9', in_reply_to_id: '1' },
    });

    expect(itemsOf(state, PENDING_MENTIONS_TIMELINE_ID)).toEqual(['3', '2']);
  });

  it('답글이 아닌 새 글은 목록을 바꾸지 않는다', () => {
    const before = stateWith(['3', '2', '1']);
    const state = timelines(before, {
      type: COMPOSE_SUBMIT_SUCCESS,
      status: { id: '9', in_reply_to_id: null },
    });

    expect(state).toBe(before);
  });

  it('목록을 아직 열지 않았으면 아무것도 하지 않는다', () => {
    const before = ImmutableMap() as unknown as TimelinesState;

    expect(
      timelines(before, {
        type: FAVOURITE_SUCCESS,
        status: fromJS({ id: '2' }),
      }),
    ).toBe(before);
  });
});
