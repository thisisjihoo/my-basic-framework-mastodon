import type { ApiCommunityGroupJSON } from 'mastodon/api_types/community_groups';

import { findGroupTags } from '../groups/tagged_group';

// 서버의 Account::MENTION_RE와 같은 자리에서 시작한다. 다른 서버 주소(@이름@서버)는 뺀다.
const MENTION_RE =
  /(?<![=/\p{L}\p{M}\p{N}\p{Pc}])@([a-z0-9_]+(?:[.-]+[a-z0-9_]+)*)(?![a-z0-9_@])/giu;

interface Segment {
  text: string;
  mention: boolean;
}

// 글을 색을 넣을 부분(있는 사람·그룹을 부른 자리)과 나머지로 나눈다. 부른 사람이 없으면 null.
export const splitMentions = (
  text: string,
  groups: Pick<ApiCommunityGroupJSON, 'id' | 'name'>[],
  isKnownUsername: (username: string) => boolean,
): Segment[] | null => {
  const ranges = [
    ...findGroupTags(text, groups),
    ...[...text.matchAll(MENTION_RE)]
      .filter(([, username = '']) => isKnownUsername(username.toLowerCase()))
      .map(({ index, 0: match }) => ({
        start: index,
        end: index + match.length,
      })),
  ].toSorted((a, b) => a.start - b.start);

  if (ranges.length === 0) {
    return null;
  }

  const segments: Segment[] = [];
  let position = 0;

  for (const { start, end } of ranges) {
    if (start < position) continue;
    segments.push({ text: text.slice(position, start), mention: false });
    segments.push({ text: text.slice(start, end), mention: true });
    position = end;
  }
  segments.push({ text: text.slice(position), mention: false });

  return segments.filter((segment) => segment.text.length > 0);
};
