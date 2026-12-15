import { fromJS, Map as ImmutableMap } from 'immutable';

import { describe, expect, it } from 'vitest';

import { COMPOSE_REPLY } from '../actions/compose';
import { STORE_HYDRATE } from '../actions/store';

import { composeReducer } from './compose';

// 이 서버: 웹 글쓰기에는 공개 범위 선택이 없어서, 설정의 기본값과 상관없이 팔로워 전용으로 시작한다.
const hydrated = () =>
  composeReducer(undefined, {
    type: STORE_HYDRATE,
    state: ImmutableMap({
      compose: fromJS({ me: '1', default_privacy: 'public' }),
    }),
  });

const replyTo = (visibility: string) =>
  composeReducer(hydrated(), {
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
  it('starts new posts as followers-only even if the setting says public', () => {
    expect(hydrated().get('privacy')).toBe('private');
  });

  it('starts replies as followers-only', () => {
    expect(replyTo('public').get('privacy')).toBe('private');
  });

  it('keeps a narrower visibility of the original post', () => {
    expect(replyTo('direct').get('privacy')).toBe('direct');
  });
});
