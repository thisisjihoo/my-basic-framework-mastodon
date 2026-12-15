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
});
