import { findTaggedGroups, suggestGroups } from '../tagged_group';

const groups = [
  { id: '1', name: '그룹A' },
  { id: '2', name: '그룹' },
  { id: '3', name: 'team_1' },
];

const tagged = (text: string) =>
  findTaggedGroups(text, groups).map(({ id }) => id);

describe('findTaggedGroups', () => {
  it.each([
    ['@그룹A 안녕', ['1']],
    ['안녕 @그룹a에게', ['1']],
    ['@그룹 안녕', ['2']],
    ['(@TEAM_1)', ['3']],
    ['@그룹A @team_1', ['1', '3']],
    ['@그룹A @그룹A', ['1']],
  ])('%s에서 그룹을 찾는다', (text, ids) => {
    expect(tagged(text)).toEqual(ids);
  });

  it.each(['그룹A', 'a@team_1', '@team_12', '@team_1@example.com', '@없음'])(
    '%s는 그룹이 아니다',
    (text) => {
      expect(tagged(text)).toEqual([]);
    },
  );
});

describe('suggestGroups', () => {
  it('이름 일부로 찾고 대소문자를 가리지 않는다', () => {
    expect(suggestGroups('@그', groups).map(({ id }) => id)).toEqual([
      '1',
      '2',
    ]);
    expect(suggestGroups('@TEAM', groups).map(({ id }) => id)).toEqual(['3']);
    expect(suggestGroups('@없음', groups)).toEqual([]);
  });
});
