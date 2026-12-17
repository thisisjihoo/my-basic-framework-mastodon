import { splitMentions } from '../mention_segments';

const groups = [{ id: '1', name: '그룹A' }];
const known = (username: string) => ['admin', 'chara_a'].includes(username);

const mentions = (text: string) =>
  splitMentions(text, groups, known)
    ?.filter(({ mention }) => mention)
    .map((segment) => segment.text);

describe('splitMentions', () => {
  it.each([
    ['@admin 안녕', ['@admin']],
    ['@Admin님 @chara_a.', ['@Admin', '@chara_a']],
    ['@그룹A에게 @admin', ['@그룹A', '@admin']],
  ])('%s에서 부른 자리를 찾는다', (text, expected) => {
    expect(mentions(text)).toEqual(expected);
  });

  it.each([
    '안녕',
    '@nobody',
    '@admi',
    'a@admin',
    '@admin@example.com',
    '@그룹B',
  ])('%s에는 색을 넣지 않는다', (text) => {
    expect(mentions(text)).toBeUndefined();
  });

  it('나눈 조각을 이으면 원래 글과 같다', () => {
    const text = '안녕 @admin\n\n@그룹A와 함께 ';
    const segments = splitMentions(text, groups, known) ?? [];
    expect(segments.map((segment) => segment.text).join('')).toBe(text);
  });
});
