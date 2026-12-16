import { defineMessages, useIntl } from 'react-intl';

import { DisplayName } from '@/mastodon/components/display_name';
import { Icon } from '@/mastodon/components/icon';
import { useAccount } from '@/mastodon/hooks/useAccount';
import LockIcon from '@/material-icons/400-24px/lock.svg?react';

const messages = defineMessages({
  locked: {
    id: 'community.profile.locked',
    defaultMessage: 'Private account',
  },
});

export const LockedIcon: React.FC = () => {
  const intl = useIntl();

  return (
    <Icon
      id='lock'
      icon={LockIcon}
      aria-label={intl.formatMessage(messages.locked)}
    />
  );
};

// 프로필 머리의 이름 줄(시안 Profile): 이름, 자물쇠, 아이디.
// 로컬 계정의 acct에는 도메인이 없어서 `@chara_a`로 보인다.
export const ProfileName: React.FC<{ accountId: string }> = ({ accountId }) => {
  const account = useAccount(accountId);

  if (!account) {
    return null;
  }

  return (
    <div className='community-profile__who'>
      <h2 className='community-profile__name'>
        <DisplayName account={account} variant='simple' />
        {account.locked && <LockedIcon />}
      </h2>
      <div className='community-profile__handle'>@{account.acct}</div>
    </div>
  );
};
