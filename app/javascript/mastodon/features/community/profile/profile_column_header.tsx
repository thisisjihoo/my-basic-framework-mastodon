import { FormattedMessage } from 'react-intl';

import { ColumnBackButton } from '@/mastodon/components/column_back_button';
import { ColumnHeader } from '@/mastodon/components/column_header';
import { DisplayName } from '@/mastodon/components/display_name';
import { useAccount } from '@/mastodon/hooks/useAccount';

// 프로필 위쪽 줄(시안 Profile): 뒤로 버튼, 이름, 게시물 수.
// 팔로워/팔로잉 화면에서는 게시물 수 대신 아이디를 보여 준다.
export const ProfileColumnHeader: React.FC<{
  accountId?: string | null;
  multiColumn?: boolean;
  withHandle?: boolean;
}> = ({ accountId, multiColumn, withHandle }) => {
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
            {withHandle ? (
              `@${account.acct}`
            ) : (
              <FormattedMessage
                id='community.profile.posts_count'
                defaultMessage='{count, plural, one {# post} other {# posts}}'
                values={{ count: account.statuses_count }}
              />
            )}
          </small>
        </>
      }
    />
  );
};
