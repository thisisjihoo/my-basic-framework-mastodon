import { FormattedMessage } from 'react-intl';

import { ColumnBackButton } from '@/mastodon/components/column_back_button';
import { ColumnHeader } from '@/mastodon/components/column_header';
import { DisplayName } from '@/mastodon/components/display_name';
import { useAccount } from '@/mastodon/hooks/useAccount';

// 프로필 위쪽 줄(시안 Profile): 뒤로 버튼, 이름, 게시물 수
export const ProfileColumnHeader: React.FC<{
  accountId?: string | null;
  multiColumn?: boolean;
}> = ({ accountId, multiColumn }) => {
  const account = useAccount(accountId);

  if (!account) {
    return <ColumnBackButton />;
  }

  return (
    <ColumnHeader
      className='community-profile-head'
      showBackButton
      multiColumn={multiColumn}
      title={
        <>
          <DisplayName account={account} variant='simple' />
          <small className='community-profile-head__count'>
            <FormattedMessage
              id='community.profile.posts_count'
              defaultMessage='{count, plural, one {# post} other {# posts}}'
              values={{ count: account.statuses_count }}
            />
          </small>
        </>
      }
    />
  );
};
