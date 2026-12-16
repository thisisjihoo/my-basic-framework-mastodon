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
  const following = useAppSelector(
    (state) => !!state.relationships.get(accountId)?.following,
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

  // 열람 권한자는 비공개 계정의 글도 보이므로, 비어 있으면 정말 글이 없는 것이다.
  if (
    account?.locked &&
    accountId !== me &&
    !following &&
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
