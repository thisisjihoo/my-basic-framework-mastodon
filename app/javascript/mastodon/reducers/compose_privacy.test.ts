import { fromJS, Map as ImmutableMap } from 'immutable';

import { describe, expect, it } from 'vitest';

import { COMPOSE_REPLY } from '../actions/compose';
import { STORE_HYDRATE } from '../actions/store';

import { composeReducer } from './compose';

// 이 서버: 새 글은 설정의 기본 공개 범위로 시작하되, "언급된 사람만"(DM)은 기본값이 될 수 없다.
const hydrated = (defaultPrivacy: string) =>
  composeReducer(undefined, {
    type: STORE_HYDRATE,
    state: ImmutableMap({
      compose: fromJS({ me: '1', default_privacy: defaultPrivacy }),
    }),
  });

const replyTo = (defaultPrivacy: string, visibility: string) =>
  composeReducer(hydrated(defaultPrivacy), {
    type: COMPOSE_REPLY,
    status: fromJS({
      id: '10',
      account: { id: '2', acct: 'a' },
      mentions: [],
      visibility,
      language: 'ko',
      spoiler_text: '',
    }),
  });

describe('compose privacy (community)', () => {
  it.each(['public', 'unlisted', 'private'])(
    '새 글은 설정의 기본 공개 범위(%s)로 시작한다',
    (value) => {
      expect(hydrated(value).get('privacy')).toBe(value);
    },
  );

  it('기본값이 DM으로 들어와도(공유 링크) 팔로워 전용으로 시작한다', () => {
    expect(hydrated('direct').get('privacy')).toBe('private');
  });

  it('답글은 원글보다 넓어지지 않는다', () => {
    expect(replyTo('public', 'private').get('privacy')).toBe('private');
    expect(replyTo('public', 'direct').get('privacy')).toBe('direct');
  });

  it('원글이 더 넓으면 답글은 기본 공개 범위를 따른다', () => {
    expect(replyTo('unlisted', 'public').get('privacy')).toBe('unlisted');
  });

  it('기본값이 DM이어도 공개 글에 단 답글은 팔로워 전용으로 시작한다', () => {
    expect(replyTo('direct', 'public').get('privacy')).toBe('private');
  });
});
