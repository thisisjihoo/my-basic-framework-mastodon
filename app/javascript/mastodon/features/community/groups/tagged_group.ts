import type { ApiCommunityGroupJSON } from '@/mastodon/api_types/community_groups';

// 서버의 CommunityGroup::TAG_RE, tagged_in과 같은 규칙이다(화면 안내용, 실제 판단은 서버가 한다).
// 이름 뒤에 조사가 붙은 "@그룹A에게"도 그룹으로 본다.
const TAG_RE =
  /(?<![=/\p{L}\p{M}\p{N}\p{Pc}])@([a-zA-Z0-9_가-힣]+)(?![a-zA-Z0-9_가-힣@])/gu;

const matches = (token: string, name: string) =>
  token === name ||
  (token.startsWith(name) && /^[가-힣]/.test(token.slice(name.length)));

type Group = Pick<ApiCommunityGroupJSON, 'id' | 'name'>;

// 글에서 그룹을 부른 자리. 끝은 조사를 뺀 이름까지다.
export const findGroupTags = <T extends Group>(text: string, groups: T[]) => {
  const longestFirst = groups.toSorted((a, b) => b.name.length - a.name.length);

  return [...text.matchAll(TAG_RE)].flatMap(({ index, 1: token = '' }) => {
    const group = longestFirst.find(({ name }) =>
      matches(token.toLowerCase(), name.toLowerCase()),
    );
    return group
      ? [{ group, start: index, end: index + group.name.length + 1 }]
      : [];
  });
};

export const findTaggedGroups = <T extends Group>(
  text: string,
  groups: T[],
) => [
  ...new Set(
    findGroupTags(text.normalize('NFC'), groups).map(({ group }) => group),
  ),
];

// '@' 추천: 친 글자로 시작하는 그룹
export const suggestGroups = (
  token: string,
  groups: ApiCommunityGroupJSON[],
) => {
  const query = token.slice(1).normalize('NFC').toLowerCase();

  return groups.filter(({ name }) => name.toLowerCase().startsWith(query));
};
