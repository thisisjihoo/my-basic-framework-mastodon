import type { FC } from 'react';

import { FormattedMessage } from 'react-intl';

import { useStatus } from '@/mastodon/hooks/useStatus';

// 이 서버: 열람 권한이 없었다면 못 봤을 글에 붙는 표시.
// 판단은 서버가 하고(viewed_by_permission), 권한을 가진 본인에게만 값이 온다.
export const PermissionNote: FC<{ statusId: string }> = ({ statusId }) => {
  const status = useStatus(statusId);

  // 그룹 글을 받는 사람 수. 운영 계정에게만 값이 온다(시안 GroupPostOperator).
  const recipients = status?.community_group?.recipients_count;

  return (
    <>
      {status?.viewed_by_permission && (
        <div className='community-post__permission-note'>
          <FormattedMessage
            id='community.status.viewed_by_permission'
            defaultMessage='Viewed with your permission to see all posts'
          />
        </div>
      )}
      {recipients !== undefined && (
        <div className='community-post__permission-note'>
          <FormattedMessage
            id='community.groups.recipients'
            defaultMessage='Only visible to the operator · {count, plural, one {# recipient} other {# recipients}}'
            values={{ count: recipients }}
          />
        </div>
      )}
    </>
  );
};
