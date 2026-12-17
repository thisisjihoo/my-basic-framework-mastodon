import type { Map as ImmutableMap } from 'immutable';

// 글쓰기 액션이 이 파일을 쓴다. 'mastodon/store'에서 가져오면 서로를 부르게 되어 깨진다.
import { createAppSelector } from 'mastodon/store/typed_functions';

import { findTaggedGroups } from './tagged_group';

// 답글·수정·다시 쓰기에서 원래 글이 속한 그룹(compose 리듀서의 community_group)
type BoundGroup = ImmutableMap<string, string | boolean> | null;

export type ComposeGroupProblem =
  | 'many'
  | 'other'
  | 'edit'
  | 'deleted'
  | 'missing';

// 지금 쓰는 글이 어느 그룹의 글이 될지. 서버의 PostStatusService#resolve_community_group과 같은 규칙이고,
// 실제 판단은 서버가 한다. 여기서 고른 id를 함께 보내면 서버 판단과 다를 때 올라가지 않는다.
export const selectComposeGroup = createAppSelector(
  [
    (state) => state.compose.get('text') as string,
    (state) =>
      state.compose.get('spoiler')
        ? (state.compose.get('spoiler_text') as string)
        : '',
    (state) => state.compose.get('id') !== null,
    (state) => state.compose.get('in_reply_to') !== null,
    (state) => state.compose.get('community_group') as BoundGroup,
    (state) => state.communityGroups.items,
  ],
  (text, spoilerText, isEditing, isReply, bound, groups) => {
    const tagged = findTaggedGroups(`${text}\n${spoilerText}`, groups ?? []);
    const boundId = bound?.get('id') as string | undefined;
    const id = boundId ?? tagged[0]?.id;

    if (!id) {
      return null;
    }

    const name = (bound?.get('name') as string | undefined) ?? tagged[0]?.name;
    const others = tagged.some((group) => group.id !== id);
    let problem: ComposeGroupProblem | undefined;

    if (isEditing) {
      if (others || !boundId) problem = 'edit';
    } else if (bound?.get('deleted')) {
      problem = 'deleted';
    } else if (others) {
      problem = boundId ? 'other' : 'many';
    } else if (boundId && !isReply && tagged.length === 0) {
      problem = 'missing';
    }

    return { id, name, problem };
  },
);
