import type { StatusVisibility } from '@/mastodon/api_types/statuses';

// 이 서버: 공개 범위 "언급된 사람만"(DM)은 채팅이 대신하므로 글쓰기에서 고를 수 없다.
// 다만 지금 범위가 DM이거나 DM에 답글을 다는 중이면 남겨 둔다
// (화면이 깨지지 않고, 다른 범위로 바꿨다가 다시 DM으로 돌아갈 수 있게).
export function withoutDirectVisibility<T extends { value: StatusVisibility }>(
  items: T[],
  current: StatusVisibility,
  replyToVisibility?: StatusVisibility | null,
): T[] {
  if (current === 'direct' || replyToVisibility === 'direct') return items;

  return items.filter((item) => item.value !== 'direct');
}
