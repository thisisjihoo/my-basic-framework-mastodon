import type { FC } from 'react';

import { FormattedMessage } from 'react-intl';

import { useStatus } from '@/mastodon/hooks/useStatus';

// 이 서버: 열람 권한이 없었다면 못 봤을 글에 붙는 표시.
// 판단은 서버가 하고(viewed_by_permission), 권한을 가진 본인에게만 값이 온다.
export const PermissionNote: FC<{ statusId: string }> = ({ statusId }) => {
  const status = useStatus(statusId);

  if (!status?.viewed_by_permission) {
    return null;
  }

  return (
    <div className='community-post__permission-note'>
      <FormattedMessage
        id='community.status.viewed_by_permission'
        defaultMessage='Viewed with your permission to see all posts'
      />
    </div>
  );
};
