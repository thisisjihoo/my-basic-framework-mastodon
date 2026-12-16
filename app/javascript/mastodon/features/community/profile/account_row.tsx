import { Fragment } from 'react';

import { Link } from 'react-router-dom';

import { Avatar } from '@/mastodon/components/avatar';
import { DisplayName } from '@/mastodon/components/display_name';
import { EmojiHTML } from '@/mastodon/components/emoji/html';
import { FollowButton } from '@/mastodon/components/follow_button';
import { useAccount } from '@/mastodon/hooks/useAccount';
import { me } from '@/mastodon/initial_state';
import type { OnElementHandler } from '@/mastodon/utils/html';

import { LockedIcon } from './profile_name';

const blockTags = new Set(['p', 'br', 'ul', 'ol', 'li', 'pre', 'blockquote']);

// 줄바꿈은 빈칸으로, 링크는 글자로 바꾼다(한 줄 전체가 프로필 링크라서 링크를 겹칠 수 없다).
const toOneLine: OnElementHandler = (element, props, children) => {
  const tagName = element.tagName.toLowerCase();

  if (tagName === 'a') {
    return <span key={props.key as string}>{children}</span>;
  }
  if (blockTags.has(tagName)) {
    return <Fragment key={props.key as string}>{children} </Fragment>;
  }
  return undefined;
};

// 계정 한 줄(시안 Followers·FollowRequests): 사진, 이름, 아이디, (소개), 오른쪽 버튼
export const AccountRow: React.FC<{
  accountId: string;
  withBio?: boolean;
  children?: React.ReactNode;
}> = ({ accountId, withBio, children }) => {
  const account = useAccount(accountId);

  if (!account) {
    return null;
  }

  return (
    <div className='community-account-row'>
      <Link
        to={`/@${account.acct}`}
        className='community-account-row__link'
        data-hover-card-account={account.id}
      >
        <Avatar account={account} size={48} />
        <span className='community-account-row__text'>
          <span className='community-account-row__name'>
            <DisplayName account={account} variant='simple' />
            {withBio && account.locked && <LockedIcon />}
          </span>
          <span className='community-account-row__handle'>@{account.acct}</span>
          {withBio && account.note_emojified.length > 0 && (
            <EmojiHTML
              as='span'
              className='community-account-row__bio translate'
              htmlString={account.note_emojified}
              extraEmojis={account.emojis}
              onElement={toOneLine}
            />
          )}
        </span>
      </Link>
      {children}
    </div>
  );
};

// 팔로워/팔로잉 목록의 한 줄. 나 자신에게는 버튼이 없다.
export const FollowListRow: React.FC<{ accountId: string }> = ({
  accountId,
}) => (
  <AccountRow accountId={accountId} withBio>
    {accountId !== me && (
      <FollowButton
        accountId={accountId}
        labelLength='state'
        className='community-follow-button'
      />
    )}
  </AccountRow>
);
