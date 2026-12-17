import { Fragment } from 'react';
import type { FC } from 'react';

import { FormattedMessage } from 'react-intl';

import { Link } from 'react-router-dom';

import { useStatus } from '@/mastodon/hooks/useStatus';
import { useAppSelector } from '@/mastodon/store';

import { replyRecipients } from './reply_mention';

// 이 서버: 답글이면 본문 위에 "@이름, @이름 님에게 보내는 답글"을 보여 준다.
// 답글 받는 사람과 글에서 언급한 사람이 모두 나온다.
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

  const recipients = replyRecipients(
    status.account,
    { id: targetId, acct: knownAcct },
    status.mentions,
  );

  return (
    <div className='community-post__reply-to'>
      {recipients.length > 0 ? (
        <FormattedMessage
          id='community.status.reply_to'
          defaultMessage='Reply to {name}'
          values={{
            name: recipients.map(({ id, acct }, index) => (
              <Fragment key={id}>
                {index > 0 && ', '}
                <Link to={`/@${acct}`} data-hover-card-account={id}>
                  @{acct}
                </Link>
              </Fragment>
            )),
          }}
        />
      ) : targetId === status.account ? (
        <FormattedMessage
          id='status.continued_thread'
          defaultMessage='Continued thread'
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
