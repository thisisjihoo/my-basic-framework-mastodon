import { Link } from 'react-router-dom';

import { Avatar } from 'mastodon/components/avatar';
import { DisplayName } from 'mastodon/components/display_name';
import { useAccount } from 'mastodon/hooks/useAccount';
import { me } from 'mastodon/initial_state';

// 글쓰기 상자 위의 "나" 줄: 프로필 사진, 이름, 아이디.
// 계정 전환 버튼은 계정 전환 기능(5-9)을 만들 때 오른쪽에 넣는다.
export const ComposeHeader: React.FC<{ children?: React.ReactNode }> = ({
  children,
}) => {
  const account = useAccount(me);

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
    </div>
  );
};
