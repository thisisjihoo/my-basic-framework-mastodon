import { useEffect } from 'react';

import { FormattedMessage } from 'react-intl';

import { useIdentity } from 'mastodon/identity_context';
import { canManageCommunityGroups } from 'mastodon/permissions';
import { fetchCommunityGroups } from 'mastodon/reducers/slices/community_groups';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { selectComposeGroup } from './compose_group_selector';
import type { ComposeGroupProblem } from './compose_group_selector';
import { GroupBadge } from './group_badge';

const Problem: React.FC<{ problem: ComposeGroupProblem; name?: string }> = ({
  problem,
  name,
}) => {
  switch (problem) {
    case 'many':
      return (
        <FormattedMessage
          id='community.groups.compose_many'
          defaultMessage='You can only tag one group per post.'
        />
      );
    case 'other':
      return (
        <FormattedMessage
          id='community.groups.compose_other'
          defaultMessage='You cannot tag another group here. This post belongs to {name}.'
          values={{ name }}
        />
      );
    case 'edit':
      return (
        <FormattedMessage
          id='community.groups.compose_edit'
          defaultMessage='You cannot tag a group in an existing post. Please write a new post.'
        />
      );
    case 'deleted':
      return (
        <FormattedMessage
          id='community.groups.compose_deleted'
          defaultMessage='This group was deleted, so you cannot post to it.'
        />
      );
    case 'missing':
      return (
        <FormattedMessage
          id='community.groups.compose_missing'
          defaultMessage='This was a post for {name}. Keep @{name} in the text to post it again.'
          values={{ name }}
        />
      );
  }
};

// 입력칸 위의 공개 범위 자리. 그룹 글이면 고른 공개 범위가 쓰이지 않으므로 그룹 이름을 보여 준다.
export const ComposeAudience: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const group = useAppSelector(selectComposeGroup);

  if (!group || group.problem) {
    return children;
  }

  return (
    <GroupBadge>
      <FormattedMessage
        id='community.groups.only'
        defaultMessage='{name} only'
        values={{ name: group.name }}
      />
    </GroupBadge>
  );
};

// 그룹을 태그하면 입력칸 아래에 뜨는 안내(시안 GroupTagged)
export const ComposeGroupNotice: React.FC = () => {
  const dispatch = useAppDispatch();
  const { permissions } = useIdentity();
  const canManage = canManageCommunityGroups(permissions);
  const group = useAppSelector(selectComposeGroup);

  useEffect(() => {
    if (canManage) {
      void dispatch(fetchCommunityGroups());
    }
  }, [dispatch, canManage]);

  if (!group) {
    return null;
  }

  if (group.problem) {
    return (
      <div
        className='community-group-notice community-group-notice--problem'
        role='alert'
      >
        <Problem problem={group.problem} name={group.name} />
      </div>
    );
  }

  return (
    <div className='community-group-notice' role='status'>
      <b>
        <FormattedMessage
          id='community.groups.compose_title'
          defaultMessage='Post for {name} only'
          values={{ name: group.name }}
        />
      </b>
      <FormattedMessage
        id='community.groups.compose_hint'
        defaultMessage='Only group members and the operator can see it. Members cannot see who else receives it.'
      />
    </div>
  );
};
