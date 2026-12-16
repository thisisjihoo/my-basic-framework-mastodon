import { FormattedMessage } from 'react-intl';

import { NavLink } from 'react-router-dom';

// "팔로워 | 팔로잉" 탭(시안 Followers·Following).
// 뒤로 버튼이 다른 탭이 아니라 프로필로 돌아가도록 주소를 바꿔 끼운다(replace).
export const FollowTabs: React.FC<{ acct: string }> = ({ acct }) => (
  <div className='account__section-headline community-profile-tabs'>
    <NavLink exact replace to={`/@${acct}/followers`}>
      <FormattedMessage id='account.followers' defaultMessage='Followers' />
    </NavLink>
    <NavLink exact replace to={`/@${acct}/following`}>
      <FormattedMessage id='account.following' defaultMessage='Following' />
    </NavLink>
  </div>
);
