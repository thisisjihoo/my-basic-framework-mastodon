import type { FC } from 'react';

import { FormattedMessage } from 'react-intl';

import type { NavLinkProps } from 'react-router-dom';
import { NavLink } from 'react-router-dom';

import { useAccount } from '@/mastodon/hooks/useAccount';
import { useAccountId } from '@/mastodon/hooks/useAccountId';

import classes from './styles.module.scss';

// 해시태그로 거른 주소(/@acct/tagged/...)도 게시물 탭에 속한다.
const isPostsActive: Required<NavLinkProps>['isActive'] = (match, location) =>
  match?.url === location.pathname ||
  (!!match?.url && location.pathname.startsWith(`${match.url}/tagged/`));

// 이 서버의 프로필 탭(시안 Profile): 게시물 | 답글 | 미디어. 추천 탭은 쓰지 않는다.
export const AccountTabs: FC = () => {
  const accountId = useAccountId();
  const account = useAccount(accountId);

  if (!account) {
    return <hr className={classes.noTabs} />;
  }

  const { acct, show_media } = account;

  return (
    <div className='account__section-headline community-profile-tabs'>
      <NavLink isActive={isPostsActive} to={`/@${acct}`}>
        <FormattedMessage
          id='community.profile.tab_posts'
          defaultMessage='Posts'
        />
      </NavLink>
      <NavLink exact to={`/@${acct}/with_replies`}>
        <FormattedMessage
          id='community.profile.tab_replies'
          defaultMessage='Replies'
        />
      </NavLink>
      {show_media && (
        <NavLink exact to={`/@${acct}/media`}>
          <FormattedMessage id='account.media' defaultMessage='Media' />
        </NavLink>
      )}
    </div>
  );
};
