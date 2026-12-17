import { FormattedMessage } from 'react-intl';

import { Link } from 'react-router-dom';

import type { ApiCommunityGroupJSON } from 'mastodon/api_types/community_groups';
import { GroupIcon } from 'mastodon/features/community/groups/group_badge';

// 그룹 목록(시안 Groups·GroupsHolder). 인원수는 서버가 운영 계정에게만 준다.
export const GroupList: React.FC<{
  groups: ApiCommunityGroupJSON[];
  isOperator: boolean;
}> = ({ groups, isOperator }) => (
  <>
    {!isOperator && (
      <p className='community-groups__note'>
        <FormattedMessage
          id='community.groups.holder_note'
          defaultMessage='Only the operator can see group members. Here you can create and rename groups, and add or remove members.'
        />
      </p>
    )}

    <Link to='/groups/new' className='community-groups__new'>
      <svg viewBox='0 0 24 24' aria-hidden='true'>
        <path d='M12 5v14M5 12h14' />
      </svg>
      <FormattedMessage
        id='community.groups.new'
        defaultMessage='Create a group'
      />
    </Link>

    {groups.map(({ id, name, members_count }) => (
      <Link key={id} to={`/groups/${id}`} className='community-groups__row'>
        <span className='community-group-avatar'>
          <GroupIcon />
        </span>
        <span className='community-groups__row-text'>
          <b>{name}</b>
          {members_count !== undefined && (
            <span>
              <FormattedMessage
                id='community.groups.members_count'
                defaultMessage='{count, plural, one {# member} other {# members}}'
                values={{ count: members_count }}
              />
            </span>
          )}
        </span>
        <svg viewBox='0 0 24 24' aria-hidden='true'>
          <path d='M9 6l6 6-6 6' />
        </svg>
      </Link>
    ))}

    {groups.length === 0 && (
      <p className='community-groups__empty'>
        <FormattedMessage
          id='community.groups.empty'
          defaultMessage='No groups yet.'
        />
      </p>
    )}
  </>
);
