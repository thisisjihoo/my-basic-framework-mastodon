import { useAccountVisibility } from '@/mastodon/hooks/useAccountVisibility';
import { useRelationship } from '@/mastodon/hooks/useRelationship';
import { useIdentity } from '@/mastodon/identity_context';
import { isCommunityOperator } from '@/mastodon/permissions';

// 프로필에서 글 목록을 보여 줄지 정한다(표시용, 실제 검사는 서버가 한다).
export function useProfileVisibility(accountId?: string | null) {
  const { suspended, hidden, blockedBy } = useAccountVisibility(accountId);
  const { permissions, signedIn } = useIdentity();
  const relationship = useRelationship(signedIn ? accountId : null);

  // 글쓴이의 차단은 소유자만 무시한다(서버의 AccountStatusesFilter와 같은 규칙).
  const effectiveBlockedBy = blockedBy && !isCommunityOperator(permissions);
  const unavailable = suspended || hidden || effectiveBlockedBy;
  const blocking = !!relationship?.blocking;

  return {
    suspended,
    hidden,
    blockedBy: effectiveBlockedBy,
    blocking,
    // 프로필 자체를 볼 수 없는 상태(탭도 숨긴다)
    unavailable,
    // 글 목록을 비우고 안내 문구만 보여 주는 상태
    forceEmpty: unavailable || blocking,
  };
}
