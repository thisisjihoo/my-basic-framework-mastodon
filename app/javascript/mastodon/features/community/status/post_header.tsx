import type { FC, MouseEventHandler } from 'react';

import { FormattedMessage } from 'react-intl';

import { Link } from 'react-router-dom';

import IconPinned from '@/images/icons/icon_pinned.svg?react';
import { Avatar } from '@/mastodon/components/avatar';
import { AvatarOverlay } from '@/mastodon/components/avatar_overlay';
import { LinkedDisplayName } from '@/mastodon/components/display_name';
import { Icon } from '@/mastodon/components/icon';
import { RelativeTimestamp } from '@/mastodon/components/relative_timestamp';
import { StatusAudience } from '@/mastodon/features/community/groups/group_badge';
import type { Account, AccountShapeFull } from '@/mastodon/models/account';
import { selectAccountStatus } from '@/mastodon/selectors/statuses';
import { useAppSelector } from '@/mastodon/store';

// 이 서버의 글 카드 머리(시안 Main): 왼쪽 사진, 오른쪽에 "이름 🔒 @아이디 · 시각" 한 줄.
// 점 3개 메뉴는 StatusActionBar가 그리고 CSS로 오른쪽 위에 놓는다.
export const PostHeader: FC<{
  statusId: string;
  account?: Account | AccountShapeFull; // 부스트한 사람
  avatarSize?: number;
  featured?: boolean;
  onHeaderClick?: MouseEventHandler<HTMLDivElement>;
}> = ({ statusId, account, avatarSize = 46, featured, onHeaderClick }) => {
  const status = useAppSelector((state) =>
    selectAccountStatus(state, statusId),
  );
  if (!status) {
    return null;
  }

  const author = status.account;

  return (
    <>
      <Link
        to={`/@${author.acct}`}
        className='community-post__avatar'
        data-hover-card-account={author.id}
        tabIndex={-1}
        aria-hidden
      >
        {account ? (
          <AvatarOverlay account={author} friend={account} size={avatarSize} />
        ) : (
          <Avatar account={author} size={avatarSize} />
        )}
      </Link>

      {featured && (
        <div className='community-post__pinned'>
          <Icon id='pinned' icon={IconPinned} />
          <FormattedMessage
            id='account.timeline.pinned'
            defaultMessage='Pinned'
          />
        </div>
      )}

      {/* 빈 곳을 누르면 글이 열린다. 키보드로는 시각 링크를 쓴다. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */}
      <div
        className='status__info community-post__header'
        onClick={onHeaderClick}
        onAuxClick={onHeaderClick}
      >
        <LinkedDisplayName
          displayProps={{ account: author, variant: 'simple' }}
          className='status__display-name'
        />

        <span className='status__visibility-icon'>
          <StatusAudience statusId={status.id} />
        </span>

        <Link
          to={`/@${author.acct}/${status.id}`}
          className='status__relative-time'
        >
          <span className='community-post__handle'>@{author.acct}</span>
          <span aria-hidden>·</span>
          <RelativeTimestamp timestamp={status.created_at} />
        </Link>
      </div>
    </>
  );
};
