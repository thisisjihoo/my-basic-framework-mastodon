import { useCallback, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { useHistory } from 'react-router-dom';

import { showAlert, showAlertForError } from 'mastodon/actions/alerts';
import { apiCreateCommunityGroup } from 'mastodon/api/community_groups';
import { DisplayName } from 'mastodon/components/display_name';
import { useAccount } from 'mastodon/hooks/useAccount';
import { fetchCommunityGroups } from 'mastodon/reducers/slices/community_groups';
import { useAppDispatch } from 'mastodon/store';

import { AccountSearch } from './account_search';
import { NameField, nameErrorFrom } from './name_field';

const messages = defineMessages({
  created: {
    id: 'community.groups.created',
    defaultMessage: 'Group created.',
  },
  unpick: {
    id: 'community.groups.unpick',
    defaultMessage: 'Deselect {name}',
  },
});

const Chip: React.FC<{
  accountId: string;
  onRemove: (id: string) => void;
}> = ({ accountId, onRemove }) => {
  const intl = useIntl();
  const account = useAccount(accountId);

  const handleClick = useCallback(() => {
    onRemove(accountId);
  }, [onRemove, accountId]);

  return (
    <button
      type='button'
      className='community-groups__chip'
      aria-label={intl.formatMessage(messages.unpick, {
        name: account?.acct,
      })}
      onClick={handleClick}
    >
      <DisplayName account={account} variant='simple' />
      <span aria-hidden='true'>✕</span>
    </button>
  );
};

const PickButton: React.FC<{
  accountId: string;
  picked: boolean;
  onToggle: (id: string) => void;
}> = ({ accountId, picked, onToggle }) => {
  const handleClick = useCallback(() => {
    onToggle(accountId);
  }, [onToggle, accountId]);

  return (
    <button
      type='button'
      className='community-groups__pill'
      aria-pressed={picked}
      onClick={handleClick}
    >
      {picked ? (
        <FormattedMessage
          id='community.groups.picked'
          defaultMessage='Selected'
        />
      ) : (
        <FormattedMessage id='community.groups.add' defaultMessage='Add' />
      )}
    </button>
  );
};

// 새 그룹 만들기(시안 GroupNew)
export const NewGroup: React.FC = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const history = useHistory();
  const [name, setName] = useState('');
  const [picks, setPicks] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleName = useCallback((value: string) => {
    setName(value);
    setError(null);
  }, []);

  const handleToggle = useCallback((id: string) => {
    setPicks((current) =>
      current.includes(id)
        ? current.filter((pick) => pick !== id)
        : [...current, id],
    );
  }, []);

  const canCreate = name.length > 0 && picks.length > 0 && !submitting;

  const create = useCallback(async () => {
    setSubmitting(true);

    try {
      const group = await apiCreateCommunityGroup(name, picks);
      await dispatch(fetchCommunityGroups());
      dispatch(showAlert({ message: intl.formatMessage(messages.created) }));
      history.replace(`/groups/${group.id}`);
    } catch (err) {
      const nameError = nameErrorFrom(err);
      setError(nameError);
      if (!nameError) dispatch(showAlertForError(err));
      setSubmitting(false);
    }
  }, [name, picks, dispatch, history, intl]);

  const handleSubmit = useCallback(
    (e: React.SyntheticEvent) => {
      e.preventDefault();
      if (canCreate) void create();
    },
    [canCreate, create],
  );

  return (
    <>
      <form
        className='community-groups__section community-groups__form'
        onSubmit={handleSubmit}
      >
        <label htmlFor='community-group-name'>
          <FormattedMessage
            id='community.groups.name'
            defaultMessage='Group name'
          />
        </label>
        <NameField
          id='community-group-name'
          value={name}
          error={error}
          onChange={handleName}
        />
        <p className='community-groups__hint'>
          <FormattedMessage
            id='community.groups.name_hint'
            defaultMessage='Without spaces, so you can tag it as @name in posts.'
          />
        </p>

        {picks.length > 0 && (
          <div className='community-groups__chips'>
            {picks.map((id) => (
              <Chip key={id} accountId={id} onRemove={handleToggle} />
            ))}
          </div>
        )}

        <button
          type='submit'
          className='community-groups__submit'
          disabled={!canCreate}
        >
          <FormattedMessage
            id='community.groups.create'
            defaultMessage='Create group'
          />
        </button>
      </form>

      <AccountSearch mode='new'>
        {(id) => (
          <PickButton
            accountId={id}
            picked={picks.includes(id)}
            onToggle={handleToggle}
          />
        )}
      </AccountSearch>
    </>
  );
};
