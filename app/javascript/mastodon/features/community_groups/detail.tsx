import { useCallback, useEffect, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { useHistory } from 'react-router-dom';

import { showAlert, showAlertForError } from 'mastodon/actions/alerts';
import { importFetchedAccounts } from 'mastodon/actions/importer';
import { openModal } from 'mastodon/actions/modal';
import {
  apiAddCommunityGroupMember,
  apiGetCommunityGroupMembers,
  apiRemoveCommunityGroupMember,
  apiRenameCommunityGroup,
} from 'mastodon/api/community_groups';
import type { ApiCommunityGroupJSON } from 'mastodon/api_types/community_groups';
import { LoadingIndicator } from 'mastodon/components/loading_indicator';
import { GroupIcon } from 'mastodon/features/community/groups/group_badge';
import { AccountRow } from 'mastodon/features/community/profile/account_row';
import { useAccount } from 'mastodon/hooks/useAccount';
import {
  deleteCommunityGroup,
  fetchCommunityGroups,
} from 'mastodon/reducers/slices/community_groups';
import { useAppDispatch } from 'mastodon/store';

import { AccountSearch } from './account_search';
import { NameField, nameErrorFrom } from './name_field';

const messages = defineMessages({
  rename: { id: 'community.groups.rename', defaultMessage: 'Rename group' },
  renamed: { id: 'community.groups.renamed', defaultMessage: 'Group renamed.' },
  added: {
    id: 'community.groups.added',
    defaultMessage: 'Added @{handle} to {group}.',
  },
  removed: {
    id: 'community.groups.removed',
    defaultMessage: 'Removed @{handle} from {group}.',
  },
  deleted: {
    id: 'community.groups.deleted_toast',
    defaultMessage: 'Group deleted.',
  },
  deleteTitle: {
    id: 'community.groups.delete_title',
    defaultMessage: 'Delete this group?',
  },
  deleteMessage: {
    id: 'community.groups.delete_message',
    defaultMessage:
      'The group name goes away, and posts to this group will only be visible to the operator and their authors.',
  },
  deleteConfirm: {
    id: 'community.groups.delete_confirm',
    defaultMessage: 'Delete',
  },
});

const GroupName: React.FC<{ group: ApiCommunityGroupJSON }> = ({ group }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleStart = useCallback(() => {
    setDraft(group.name);
    setError(null);
  }, [group.name]);

  const handleCancel = useCallback(() => {
    setDraft(null);
  }, []);

  const handleDraft = useCallback((value: string) => {
    setDraft(value);
    setError(null);
  }, []);

  const save = useCallback(
    async (name: string) => {
      try {
        await apiRenameCommunityGroup(group.id, name);
        await dispatch(fetchCommunityGroups());
        setDraft(null);
        dispatch(showAlert({ message: intl.formatMessage(messages.renamed) }));
      } catch (err) {
        const nameError = nameErrorFrom(err);
        setError(nameError);
        if (!nameError) dispatch(showAlertForError(err));
      }
    },
    [group.id, dispatch, intl],
  );

  const handleSave = useCallback(
    (e: React.SyntheticEvent) => {
      e.preventDefault();
      if (draft) void save(draft);
    },
    [draft, save],
  );

  if (draft !== null) {
    return (
      <form className='community-groups__title' onSubmit={handleSave}>
        <NameField
          id='community-group-rename'
          value={draft}
          error={error}
          onChange={handleDraft}
        />
        <button
          type='submit'
          className='community-groups__pill community-groups__pill--solid'
          disabled={!draft}
        >
          <FormattedMessage id='community.groups.save' defaultMessage='Save' />
        </button>
        <button
          type='button'
          className='community-groups__pill'
          onClick={handleCancel}
        >
          <FormattedMessage
            id='community.groups.cancel'
            defaultMessage='Cancel'
          />
        </button>
      </form>
    );
  }

  return (
    <div className='community-groups__title'>
      <span className='community-group-avatar'>
        <GroupIcon />
      </span>
      <h2>{group.name}</h2>
      <button
        type='button'
        className='community-groups__icon-button'
        aria-label={intl.formatMessage(messages.rename)}
        title={intl.formatMessage(messages.rename)}
        onClick={handleStart}
      >
        <svg viewBox='0 0 24 24' aria-hidden='true'>
          <path d='M4 20l1-4L16 5l3 3L8 19l-4 1z' />
        </svg>
      </button>
    </div>
  );
};

const MemberButton: React.FC<{
  accountId: string;
  group: ApiCommunityGroupJSON;
  action: 'add' | 'remove';
  onDone?: () => void;
}> = ({ accountId, group, action, onDone }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const account = useAccount(accountId);
  const [busy, setBusy] = useState(false);

  const submit = useCallback(async () => {
    const isAdding = action === 'add';
    setBusy(true);

    try {
      await (isAdding
        ? apiAddCommunityGroupMember(group.id, accountId)
        : apiRemoveCommunityGroupMember(group.id, accountId));
      // 이미 구성원이었는지와 상관없이 같은 안내를 낸다(서버 응답도 같다).
      dispatch(
        showAlert({
          message: intl.formatMessage(
            isAdding ? messages.added : messages.removed,
            { handle: account?.acct, group: group.name },
          ),
        }),
      );
      onDone?.();
    } catch (err) {
      dispatch(showAlertForError(err));
    }
    setBusy(false);
  }, [action, group, accountId, account, dispatch, intl, onDone]);

  const handleClick = useCallback(() => {
    void submit();
  }, [submit]);

  return (
    <button
      type='button'
      className='community-groups__pill'
      disabled={busy}
      onClick={handleClick}
    >
      {action === 'add' ? (
        <FormattedMessage id='community.groups.add' defaultMessage='Add' />
      ) : (
        <FormattedMessage
          id='community.groups.remove'
          defaultMessage='Remove'
        />
      )}
    </button>
  );
};

// 운영 계정: 구성원 목록이 보이고, 검색으로 추가한다(시안 GroupDetail).
const OperatorMembers: React.FC<{ group: ApiCommunityGroupJSON }> = ({
  group,
}) => {
  const dispatch = useAppDispatch();
  const [memberIds, setMemberIds] = useState<string[] | null>(null);

  const load = useCallback(() => {
    apiGetCommunityGroupMembers(group.id)
      .then((accounts) => {
        dispatch(importFetchedAccounts(accounts));
        setMemberIds(accounts.map(({ id }) => id));
      })
      .catch((err: unknown) => {
        dispatch(showAlertForError(err));
      });
  }, [dispatch, group.id]);

  const handleDone = useCallback(() => {
    load();
    void dispatch(fetchCommunityGroups());
  }, [load, dispatch]);

  useEffect(load, [load]);

  if (!memberIds) {
    return <LoadingIndicator />;
  }

  return (
    <>
      <p className='community-groups__subheading'>
        <FormattedMessage
          id='community.groups.members_heading'
          defaultMessage='{count, plural, one {# member} other {# members}} · only visible to the operator'
          values={{ count: memberIds.length }}
        />
      </p>

      {memberIds.map((id) => (
        <AccountRow key={id} accountId={id}>
          <MemberButton
            accountId={id}
            group={group}
            action='remove'
            onDone={handleDone}
          />
        </AccountRow>
      ))}

      {memberIds.length === 0 && (
        <p className='community-groups__empty'>
          <FormattedMessage
            id='community.groups.no_members'
            defaultMessage='No members yet.'
          />
        </p>
      )}

      <AccountSearch mode='add' excludeIds={memberIds}>
        {(id) => (
          <MemberButton
            accountId={id}
            group={group}
            action='add'
            onDone={handleDone}
          />
        )}
      </AccountSearch>
    </>
  );
};

const HolderTab: React.FC<{
  action: 'add' | 'remove';
  active: boolean;
  onSelect: (action: 'add' | 'remove') => void;
}> = ({ action, active, onSelect }) => {
  const handleClick = useCallback(() => {
    onSelect(action);
  }, [onSelect, action]);

  return (
    <button
      type='button'
      role='tab'
      aria-selected={active}
      className='community-groups__tab'
      onClick={handleClick}
    >
      <span>
        {action === 'add' ? (
          <FormattedMessage id='community.groups.add' defaultMessage='Add' />
        ) : (
          <FormattedMessage
            id='community.groups.remove'
            defaultMessage='Remove'
          />
        )}
      </span>
    </button>
  );
};

// 그룹 관리 권한자: 목록 없이 검색으로만 추가하고 뺀다(시안 GroupDetailHolder).
const HolderMembers: React.FC<{ group: ApiCommunityGroupJSON }> = ({
  group,
}) => {
  const [action, setAction] = useState<'add' | 'remove'>('add');

  return (
    <>
      <p className='community-groups__note'>
        <FormattedMessage
          id='community.groups.holder_detail_note'
          defaultMessage='Only the operator can see group members. Search for an account to add or remove it.'
        />
      </p>
      <div className='community-groups__tabs' role='tablist'>
        <HolderTab
          action='add'
          active={action === 'add'}
          onSelect={setAction}
        />
        <HolderTab
          action='remove'
          active={action === 'remove'}
          onSelect={setAction}
        />
      </div>
      <AccountSearch key={action} mode={action}>
        {(id) => <MemberButton accountId={id} group={group} action={action} />}
      </AccountSearch>
    </>
  );
};

export const GroupDetail: React.FC<{
  group: ApiCommunityGroupJSON;
  isOperator: boolean;
}> = ({ group, isOperator }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const history = useHistory();

  const handleDelete = useCallback(() => {
    dispatch(
      openModal({
        modalType: 'CONFIRM',
        modalProps: {
          title: intl.formatMessage(messages.deleteTitle),
          message: intl.formatMessage(messages.deleteMessage),
          confirm: intl.formatMessage(messages.deleteConfirm),
          onConfirm: async () => {
            const result = await dispatch(
              deleteCommunityGroup({ id: group.id }),
            );
            if (deleteCommunityGroup.fulfilled.match(result)) {
              history.replace('/groups');
              dispatch(
                showAlert({ message: intl.formatMessage(messages.deleted) }),
              );
            }
          },
        },
      }),
    );
  }, [dispatch, history, intl, group.id]);

  return (
    <>
      <GroupName group={group} />

      {isOperator ? (
        <OperatorMembers group={group} />
      ) : (
        <HolderMembers group={group} />
      )}

      <div className='community-groups__section'>
        <button
          type='button'
          className='community-groups__delete'
          onClick={handleDelete}
        >
          <FormattedMessage
            id='community.groups.delete'
            defaultMessage='Delete group'
          />
        </button>
      </div>
    </>
  );
};
