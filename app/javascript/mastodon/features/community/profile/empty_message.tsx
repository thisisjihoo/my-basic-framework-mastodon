import { FormattedMessage } from 'react-intl';

import { LimitedAccountHint } from '@/mastodon/components/limited_account_hint';
import { useAccount } from '@/mastodon/hooks/useAccount';
import { useCurrentAccountId } from '@/mastodon/hooks/useAccountId';
import { useIdentity } from '@/mastodon/identity_context';
import { canViewAllContent } from '@/mastodon/permissions';
import { useAppSelector } from '@/mastodon/store';

import { useProfileVisibility } from './use_profile_visibility';

// 프로필에 보여 줄 글이 없을 때의 문구. 게시물·답글·미디어 탭이 함께 쓴다.
export const ProfileEmptyMessage: React.FC<{ accountId: string }> = ({
  accountId,
}) => {
  const account = useAccount(accountId);
  const me = useCurrentAccountId();
  const { permissions } = useIdentity();
  const relationship = useAppSelector((state) =>
    state.relationships.get(accountId),
  );
  const { suspended, hidden, blockedBy, blocking } =
    useProfileVisibility(accountId);

  if (suspended) {
    return (
      <FormattedMessage
        id='empty_column.account_suspended'
        defaultMessage='Account suspended'
      />
    );
  }

  if (hidden) {
    return <LimitedAccountHint accountId={accountId} />;
  }

  if (blockedBy) {
    return (
      <FormattedMessage
        id='empty_column.account_unavailable'
        defaultMessage='Profile unavailable'
      />
    );
  }

  if (blocking) {
    return (
      <FormattedMessage
        id='community.profile.empty_blocked'
        defaultMessage='You blocked this account.'
      />
    );
  }

  // 기본 공개 범위가 팔로워 전용이라, 공개 계정도 글이 있는데 안 보이면 팔로우하라고 알린다.
  // 관계를 아직 받지 못했으면 이미 팔로우한 계정일 수 있으므로 기다린다.
  const hasUnseenPosts = !!relationship && !!account?.statuses_count;

  // 열람 권한자는 모든 글이 보이므로, 비어 있으면 정말 글이 없는 것이다.
  if (
    (account?.locked || hasUnseenPosts) &&
    accountId !== me &&
    !relationship?.following &&
    !canViewAllContent(permissions)
  ) {
    return (
      <FormattedMessage
        id='community.profile.empty_locked'
        defaultMessage='Follow this account to see their posts.'
      />
    );
  }

  return (
    <FormattedMessage
      id='community.profile.empty'
      defaultMessage='No posts yet.'
    />
  );
};
