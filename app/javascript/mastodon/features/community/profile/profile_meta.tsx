import type { ReactNode } from 'react';

import { FormattedMessage, FormattedNumber } from 'react-intl';

import { Link } from 'react-router-dom';

import { FormattedDateWrapper } from '@/mastodon/components/formatted_date';
import { Icon } from '@/mastodon/components/icon';
import { useAccount } from '@/mastodon/hooks/useAccount';
import CalendarIcon from '@/svg-icons/calendar.svg?react';

const bold = (chunks: ReactNode) => <strong>{chunks}</strong>;

// 프로필 머리 아래쪽(시안 Profile): 가입일, 팔로우 중 / 팔로워
export const ProfileMeta: React.FC<{ accountId: string }> = ({ accountId }) => {
  const account = useAccount(accountId);

  if (!account) {
    return null;
  }

  return (
    <>
      <div className='community-profile__joined'>
        <Icon id='calendar' icon={CalendarIcon} />
        <span>
          <FormattedMessage
            id='community.profile.joined'
            defaultMessage='Joined: {date}'
            values={{
              date: (
                <FormattedDateWrapper
                  value={account.created_at}
                  year='numeric'
                  month='long'
                />
              ),
            }}
          />
        </span>
      </div>

      <div className='community-profile__counts'>
        <Link to={`/@${account.acct}/following`}>
          <FormattedMessage
            id='community.profile.following_count'
            defaultMessage='<b>{count}</b> Following'
            values={{
              b: bold,
              count: <FormattedNumber value={account.following_count} />,
            }}
          />
        </Link>
        <Link to={`/@${account.acct}/followers`}>
          <FormattedMessage
            id='community.profile.followers_count'
            defaultMessage='<b>{count}</b> Followers'
            values={{
              b: bold,
              count: <FormattedNumber value={account.followers_count} />,
            }}
          />
        </Link>
      </div>
    </>
  );
};
