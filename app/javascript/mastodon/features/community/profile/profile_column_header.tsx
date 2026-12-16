import { useEffect } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { Link } from 'react-router-dom';

import { refreshRequestedRelationship } from '@/mastodon/actions/accounts';
import { ColumnBackButton } from '@/mastodon/components/column_back_button';
import { ColumnHeader } from '@/mastodon/components/column_header';
import { DisplayName } from '@/mastodon/components/display_name';
import { Icon } from '@/mastodon/components/icon';
import { useAccount } from '@/mastodon/hooks/useAccount';
import { searchEnabled } from '@/mastodon/initial_state';
import { useAppDispatch } from '@/mastodon/store';
import SearchIcon from '@/material-icons/400-24px/search.svg?react';

const messages = defineMessages({
  search: {
    id: 'community.profile.search_posts',
    defaultMessage: 'Search posts from this account',
  },
});

// 프로필 위쪽 줄(시안 Profile): 뒤로 버튼, 이름, 게시물 수.
// 팔로워/팔로잉 화면에서는 게시물 수 대신 아이디를 보여 준다.
export const ProfileColumnHeader: React.FC<{
  accountId?: string | null;
  multiColumn?: boolean;
  withHandle?: boolean;
}> = ({ accountId, multiColumn, withHandle }) => {
  const intl = useIntl();
  const account = useAccount(accountId);

  // 요청이 수락돼도 서버가 알려 주지 않으므로, 프로필을 열 때 대기 중이면 한 번 다시 확인한다.
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (accountId) {
      dispatch(refreshRequestedRelationship(accountId));
    }
  }, [accountId, dispatch]);

  if (!account) {
    return <ColumnBackButton />;
  }

  return (
    <ColumnHeader
      className='community-profile-head'
      showBackButton
      multiColumn={multiColumn}
      extraButton={
        searchEnabled &&
        !withHandle && (
          <Link
            className='column-header__button community-profile-head__search'
            // 이 앱의 라우터는 글자로 준 주소의 ? 뒤를 나눠 읽지 못해서 따로 넘긴다.
            to={{
              pathname: '/search',
              search: new URLSearchParams({
                q: `from:@${account.acct}`,
                type: 'statuses',
              }).toString(),
            }}
            aria-label={intl.formatMessage(messages.search)}
            title={intl.formatMessage(messages.search)}
          >
            <Icon id='search' icon={SearchIcon} />
          </Link>
        )
      }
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
