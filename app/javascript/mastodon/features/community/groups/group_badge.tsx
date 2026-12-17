import { FormattedMessage } from 'react-intl';

import { VisibilityIcon } from '@/mastodon/components/visibility_icon';
import { useStatus } from '@/mastodon/hooks/useStatus';

// 시안(docs/design/Main.dc.html)의 그룹 아이콘
export const GroupIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='2'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
    {...props}
  >
    <circle cx='9' cy='8' r='3.5' />
    <path d='M2 20c1-5 12-5 14 0M17 5a3.5 3.5 0 010 7M18 14c3 .5 4 3 4 6' />
  </svg>
);

export const GroupBadge: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <span className='community-group-badge'>
    <GroupIcon />
    <span>{children}</span>
  </span>
);

// 글의 공개 범위 표시. 그룹 글에는 자물쇠 대신 그룹 이름이 붙는다.
export const StatusAudience: React.FC<{ statusId: string }> = ({
  statusId,
}) => {
  const status = useStatus(statusId);

  if (!status) {
    return null;
  }

  return status.community_group ? (
    <GroupBadge>
      {status.community_group.name}
      {status.community_group.deleted && (
        <>
          {' '}
          <FormattedMessage
            id='community.groups.deleted'
            defaultMessage='(deleted)'
          />
        </>
      )}
    </GroupBadge>
  ) : (
    <VisibilityIcon visibility={status.visibility} />
  );
};
