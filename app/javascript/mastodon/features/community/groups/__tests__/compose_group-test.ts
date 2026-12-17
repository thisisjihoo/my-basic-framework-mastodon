import { fromJS } from 'immutable';

import type { RootState } from 'mastodon/store';

import { selectComposeGroup } from '../compose_group_selector';

const groups = [
  { id: '1', name: '그룹A' },
  { id: '2', name: '그룹B' },
];

const select = (compose: object, items: typeof groups | null = groups) =>
  selectComposeGroup({
    compose: fromJS({
      text: '',
      spoiler: false,
      spoiler_text: '',
      id: null,
      in_reply_to: null,
      community_group: null,
      ...compose,
    }),
    communityGroups: { items, failed: false },
  } as unknown as RootState);

const bound = { id: '1', name: '그룹A', deleted: false };

describe('selectComposeGroup', () => {
  it('태그한 그룹의 글이 된다', () => {
    expect(select({ text: '@그룹A 안녕' })).toEqual({ id: '1', name: '그룹A' });
    expect(
      select({ spoiler: true, spoiler_text: '@그룹B', text: '안녕' }),
    ).toMatchObject({ id: '2' });
  });

  it('보통 글이거나 그룹 목록이 없으면 null', () => {
    expect(select({ text: '안녕' })).toBeNull();
    expect(select({ text: '@그룹A' }, null)).toBeNull();
  });

  it('그룹 글의 답글은 이름을 안 써도 그 그룹의 글이다', () => {
    expect(
      select({ text: '응', in_reply_to: '9', community_group: bound }, null),
    ).toEqual({ id: '1', name: '그룹A' });
  });

  it.each([
    ['두 그룹', { text: '@그룹A @그룹B' }, 'many'],
    [
      '답글에서 다른 그룹',
      { text: '@그룹B', in_reply_to: '9', community_group: bound },
      'other',
    ],
    [
      '삭제된 그룹의 답글',
      { in_reply_to: '9', community_group: { ...bound, deleted: true } },
      'deleted',
    ],
    ['수정하며 새로 태그', { id: '9', text: '@그룹A' }, 'edit'],
    [
      '다시 쓰면서 이름을 지움',
      { text: '안녕', community_group: bound },
      'missing',
    ],
  ])('%s이면 올릴 수 없다고 알린다', (_name, compose, problem) => {
    expect(select(compose)).toMatchObject({ problem });
  });
});
