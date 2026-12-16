import { FormattedMessage } from 'react-intl';

import { Link } from 'react-router-dom';

import { useAccount } from '@/mastodon/hooks/useAccount';

// 해시태그로 거른 주소(/@acct/tagged/...)에서 무엇으로 걸렀는지 알리고 전체 목록으로 돌아가게 한다.
export const TaggedNotice: React.FC<{ accountId: string; tagged: string }> = ({
  accountId,
  tagged,
}) => {
  const account = useAccount(accountId);

  if (!account) {
    return null;
  }

  return (
    <div className='community-profile-tagged'>
      <span>
        <FormattedMessage
          id='community.profile.tagged'
          defaultMessage='Only showing posts with {hashtag}'
          values={{ hashtag: <bdi>#{tagged}</bdi> }}
        />
      </span>
      <Link to={`/@${account.acct}`}>
        <FormattedMessage
          id='community.profile.tagged_clear'
          defaultMessage='Show all'
        />
      </Link>
    </div>
  );
};
