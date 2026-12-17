import { defineMessages, useIntl } from 'react-intl';

import { Link } from 'react-router-dom';

import MoreHorizIcon from '@/material-icons/400-24px/more_horiz.svg?react';
import { Avatar } from 'mastodon/components/avatar';
import { DisplayName } from 'mastodon/components/display_name';
import { IconButton } from 'mastodon/components/icon_button';
import { useAccount } from 'mastodon/hooks/useAccount';
import { me } from 'mastodon/initial_state';

import { useOpenAccountSwitcher } from '../account_switcher/use_open_account_switcher';

const messages = defineMessages({
  accounts: {
    id: 'community.accounts.title',
    defaultMessage: 'Switch accounts',
  },
});

// 글쓰기 상자 위의 "나" 줄: 프로필 사진, 이름, 아이디.
// 오른쪽 점 3개는 계정 전환 창을 연다.
export const ComposeHeader: React.FC<{ children?: React.ReactNode }> = ({
  children,
}) => {
  const intl = useIntl();
  const account = useAccount(me);
  const handleAccounts = useOpenAccountSwitcher();

  if (!account) {
    return null;
  }

  return (
    <div className='community-compose-me'>
      <Link
        to={`/@${account.acct}`}
        className='community-compose-me__avatar'
        title={`@${account.acct}`}
      >
        <Avatar account={account} size={48} />
      </Link>
      <div className='community-compose-me__text'>
        <div className='community-compose-me__name'>
          <DisplayName account={account} variant='simple' />
        </div>
        <div className='community-compose-me__sub'>
          {children ?? `@${account.acct}`}
        </div>
      </div>
      <IconButton
        title={intl.formatMessage(messages.accounts)}
        icon='ellipsis-h'
        iconComponent={MoreHorizIcon}
        onClick={handleAccounts}
      />
    </div>
  );
};
