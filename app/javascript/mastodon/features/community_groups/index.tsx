import { useCallback, useEffect } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { useRouteMatch } from 'react-router-dom';

import { Helmet } from '@unhead/react/helmet';

import { Column } from 'mastodon/components/column';
import { ColumnHeader } from 'mastodon/components/column_header';
import { LoadingIndicator } from 'mastodon/components/loading_indicator';
import { GroupIcon } from 'mastodon/features/community/groups/group_badge';
import { useIdentity } from 'mastodon/identity_context';
import {
  canManageCommunityGroups,
  isCommunityOperator,
} from 'mastodon/permissions';
import { fetchCommunityGroups } from 'mastodon/reducers/slices/community_groups';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { GroupDetail } from './detail';
import { GroupList } from './list';
import { NewGroup } from './new_group';

const messages = defineMessages({
  heading: { id: 'community.groups.title', defaultMessage: 'Groups' },
  new: { id: 'community.groups.new', defaultMessage: 'Create a group' },
});

const Notice: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className='empty-column-indicator'>{children}</div>
);

// 그룹 화면. 여기서 감추는 것은 보기 편하게 하려는 것이고, 권한은 서버(CommunityGroupPolicy)가 검사한다.
export const CommunityGroups: React.FC<{ multiColumn: boolean }> = ({
  multiColumn,
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const { permissions } = useIdentity();
  const canManage = canManageCommunityGroups(permissions);
  const isOperator = isCommunityOperator(permissions);
  const { items, failed } = useAppSelector((state) => state.communityGroups);
  const match = useRouteMatch<{ id: string }>('/groups/:id');
  const id = match?.params.id;
  const group = items?.find((item) => item.id === id);

  const handleReload = useCallback(() => {
    if (canManage) {
      void dispatch(fetchCommunityGroups());
    }
  }, [dispatch, canManage]);

  useEffect(() => {
    handleReload();
  }, [handleReload]);

  const title = intl.formatMessage(
    id === 'new' ? messages.new : messages.heading,
  );

  let content: React.ReactNode;

  if (!canManage) {
    content = (
      <Notice>
        <FormattedMessage
          id='community.groups.forbidden'
          defaultMessage='You do not have permission to manage groups.'
        />
      </Notice>
    );
  } else if (id === 'new') {
    content = <NewGroup />;
  } else if (!items) {
    content = failed ? (
      <Notice>
        <button type='button' className='link-button' onClick={handleReload}>
          <FormattedMessage
            id='community.scheduled.retry'
            defaultMessage='Could not load. Try again'
          />
        </button>
      </Notice>
    ) : (
      <LoadingIndicator />
    );
  } else if (!id) {
    content = <GroupList groups={items} isOperator={isOperator} />;
  } else if (group) {
    content = (
      <GroupDetail key={group.id} group={group} isOperator={isOperator} />
    );
  } else {
    content = (
      <Notice>
        <FormattedMessage
          id='community.groups.not_found'
          defaultMessage='This group does not exist.'
        />
      </Notice>
    );
  }

  return (
    <Column bindToDocument={!multiColumn} label={title}>
      <ColumnHeader
        icon='group'
        iconComponent={GroupIcon}
        title={title}
        multiColumn={multiColumn}
        showBackButton={!!id}
      />

      <div className='scrollable scrollable--flex community-groups'>
        {content}
      </div>

      <Helmet>
        <title>{title}</title>
        <meta name='robots' content='noindex' />
      </Helmet>
    </Column>
  );
};

// eslint-disable-next-line import/no-default-export
export default CommunityGroups;
