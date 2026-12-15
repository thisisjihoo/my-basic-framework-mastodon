import type { StatusVisibility } from '@/mastodon/api_types/statuses';

// 이 서버: 공개 범위 "언급된 사람만"(DM)은 채팅이 대신하므로 글쓰기에서 고를 수 없다.
// 다만 지금 범위가 이미 DM이면(DM에 답글을 다는 경우 등) 화면이 깨지지 않게 남겨 둔다.
export function withoutDirectVisibility<T extends { value: StatusVisibility }>(
  items: T[],
  current: StatusVisibility,
): T[] {
  if (current === 'direct') return items;

  return items.filter((item) => item.value !== 'direct');
}
