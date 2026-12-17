import type { ApiCommunityGroupJSON } from '@/mastodon/api_types/community_groups';

// 서버의 CommunityGroup::TAG_RE, tagged_in과 같은 규칙이다(화면 안내용, 실제 판단은 서버가 한다).
// 이름 뒤에 조사가 붙은 "@그룹A에게"도 그룹으로 본다.
const TAG_RE =
  /(?<![=/\p{L}\p{M}\p{N}\p{Pc}])@([a-zA-Z0-9_가-힣]+)(?![a-zA-Z0-9_가-힣@])/gu;

const matches = (token: string, name: string) =>
  token === name ||
  (token.startsWith(name) && /^[가-힣]/.test(token.slice(name.length)));

export const findTaggedGroups = (
  text: string,
  groups: ApiCommunityGroupJSON[],
) => {
  const longestFirst = groups.toSorted((a, b) => b.name.length - a.name.length);
  const found = new Set<ApiCommunityGroupJSON>();

  for (const [, token] of text.normalize('NFC').matchAll(TAG_RE)) {
    const group =
      token &&
      longestFirst.find(({ name }) =>
        matches(token.toLowerCase(), name.toLowerCase()),
      );
    if (group) found.add(group);
  }

  return [...found];
};

// '@' 추천: 이름 어디에 들어 있어도 찾는다.
export const suggestGroups = (
  token: string,
  groups: ApiCommunityGroupJSON[],
) => {
  const query = token.slice(1).normalize('NFC').toLowerCase();

  return groups.filter(({ name }) => name.toLowerCase().includes(query));
};
