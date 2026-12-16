import { useEffect } from 'react';
import type { FC } from 'react';

import { FormattedMessage } from 'react-intl';

import { useDebouncedCallback } from 'use-debounce';

import { expandFollowers, fetchFollowers } from '@/mastodon/actions/accounts';
import { useAccount } from '@/mastodon/hooks/useAccount';
import { useAccountId } from '@/mastodon/hooks/useAccountId';
import { useRelationship } from '@/mastodon/hooks/useRelationship';
import { selectUserListWithoutMe } from '@/mastodon/selectors/user_lists';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';

import type { EmptyMessageProps } from './components/empty';
import { BaseEmptyMessage } from './components/empty';
import { AccountListHeader } from './components/header';
import { AccountList } from './components/list';

const Followers: FC = () => {
  const accountId = useAccountId();
  const account = useAccount(accountId);
  const currentAccountId = useAppSelector(
    (state) => (state.meta.get('me') as string | null) ?? null,
  );
  const followerList = useAppSelector((state) =>
    selectUserListWithoutMe(state, 'followers', accountId),
  );

  const dispatch = useAppDispatch();
  // 그사이 바뀐 팔로우를 반영하려고 화면을 열 때마다 다시 불러온다.
  useEffect(() => {
    if (accountId) {
      dispatch(fetchFollowers(accountId));
    }
  }, [accountId, dispatch]);

  const loadMore = useDebouncedCallback(
    () => {
      if (accountId) {
        dispatch(expandFollowers(accountId));
      }
    },
    300,
    { leading: true },
  );

  const relationship = useRelationship(accountId);

  const followerId = relationship?.following ? currentAccountId : null;
  const followersExceptMeHidden = !!(
    account?.hide_collections &&
    followerList?.items.length === 0 &&
    followerId
  );

  const footer = followersExceptMeHidden && (
    <div className='empty-column-indicator'>
      <FormattedMessage
        id='followers.hide_other_followers'
        defaultMessage='This user has chosen to not make their other followers visible'
        tagName='span'
      />
    </div>
  );

  return (
    <AccountList
      accountId={accountId}
      header={accountId && <AccountListHeader accountId={accountId} />}
      footer={footer}
      emptyMessage={<EmptyMessage account={account} />}
      list={followerList}
      loadMore={loadMore}
      prependAccountId={followerId}
      scrollKey='followers'
    />
  );
};

const EmptyMessage: FC<EmptyMessageProps> = (props) => (
  <BaseEmptyMessage
    {...props}
    defaultMessage={
      <FormattedMessage
        id='community.follow_list.empty'
        defaultMessage='No one here yet.'
      />
    }
  />
);

// eslint-disable-next-line import/no-default-export -- Used by async components.
export default Followers;
