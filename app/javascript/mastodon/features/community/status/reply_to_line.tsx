import type { FC } from 'react';

import { FormattedMessage } from 'react-intl';

import { Link } from 'react-router-dom';

import { useStatus } from '@/mastodon/hooks/useStatus';
import { useAppSelector } from '@/mastodon/store';

// 이 서버: 답글이면 본문 위에 "@이름 님에게 보내는 답글"을 보여 준다.
export const ReplyToLine: FC<{ statusId: string }> = ({ statusId }) => {
  const status = useStatus(statusId);
  const targetId = status?.in_reply_to_account_id;
  const knownAcct = useAppSelector((state) =>
    targetId ? state.accounts.get(targetId)?.acct : undefined,
  );

  // 그룹 글은 누구에게 보내는지 구성원에게도 보여 주지 않는다(시안 GroupPostMember).
  if (!status?.in_reply_to_id || status.community_group) {
    return null;
  }

  // 아직 불러오지 않은 계정이면 글의 멘션 목록에서 아이디를 찾는다.
  const acct =
    knownAcct ??
    status.mentions.find((mention) => mention.id === targetId)?.acct;

  return (
    <div className='community-post__reply-to'>
      {targetId === status.account ? (
        <FormattedMessage
          id='status.continued_thread'
          defaultMessage='Continued thread'
        />
      ) : acct ? (
        <FormattedMessage
          id='community.status.reply_to'
          defaultMessage='Reply to {name}'
          values={{
            name: (
              <Link to={`/@${acct}`} data-hover-card-account={targetId}>
                @{acct}
              </Link>
            ),
          }}
        />
      ) : (
        <FormattedMessage
          id='status.replied_in_thread'
          defaultMessage='Replied in thread'
        />
      )}
    </div>
  );
};
