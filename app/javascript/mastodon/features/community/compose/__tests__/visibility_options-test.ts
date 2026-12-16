import type { StatusVisibility } from '@/mastodon/api_types/statuses';

import { withoutDirectVisibility } from '../visibility_options';

const items: { value: StatusVisibility }[] = [
  { value: 'public' },
  { value: 'unlisted' },
  { value: 'private' },
  { value: 'direct' },
];

describe('withoutDirectVisibility', () => {
  it.each<StatusVisibility>(['public', 'unlisted', 'private'])(
    '지금 범위가 %s이면 "언급된 사람만"을 뺀다',
    (current) => {
      expect(
        withoutDirectVisibility(items, current).map((i) => i.value),
      ).toEqual(['public', 'unlisted', 'private']);
    },
  );

  it('지금 범위가 이미 "언급된 사람만"이면 그대로 둔다', () => {
    expect(
      withoutDirectVisibility(items, 'direct').map((i) => i.value),
    ).toEqual(['public', 'unlisted', 'private', 'direct']);
  });

  it('DM에 답글을 다는 중이면 범위를 바꾼 뒤에도 "언급된 사람만"을 남긴다', () => {
    expect(
      withoutDirectVisibility(items, 'private', 'direct').map((i) => i.value),
    ).toEqual(['public', 'unlisted', 'private', 'direct']);
  });

  it('DM이 아닌 글에 답글을 달 때는 뺀다', () => {
    expect(
      withoutDirectVisibility(items, 'private', 'public').map((i) => i.value),
    ).toEqual(['public', 'unlisted', 'private']);
  });
});
