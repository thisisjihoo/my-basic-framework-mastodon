import { useCallback, useEffect, useId, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import type { List as ImmutableList } from 'immutable';

import { importFetchedAccounts } from '@/mastodon/actions/importer';
import {
  apiAddBrowserAccount,
  apiGetBrowserAccounts,
  apiLogOutBrowserAccounts,
  apiRemoveBrowserAccount,
  apiSwitchBrowserAccount,
} from '@/mastodon/api/browser_accounts';
import { Avatar } from '@/mastodon/components/avatar';
import { DisplayName } from '@/mastodon/components/display_name';
import { Icon } from '@/mastodon/components/icon';
import { IconButton } from '@/mastodon/components/icon_button';
import { LoadingIndicator } from '@/mastodon/components/loading_indicator';
import { useAccount } from '@/mastodon/hooks/useAccount';
import { me } from '@/mastodon/initial_state';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';
import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import DeleteIcon from '@/material-icons/400-24px/delete.svg?react';
import CheckIcon from '@/material-icons/400-24px/done.svg?react';

const messages = defineMessages({
  close: { id: 'lightbox.close', defaultMessage: 'Close' },
  current: { id: 'community.accounts.current', defaultMessage: 'In use' },
  remove: {
    id: 'community.accounts.remove',
    defaultMessage: 'Remove {name}',
  },
});

const AccountRow: React.FC<{
  id: string;
  disabled: boolean;
  onPick: (id: string) => void;
  onRemove: (id: string) => void;
}> = ({ id, disabled, onPick, onRemove }) => {
  const intl = useIntl();
  const account = useAccount(id);
  const current = id === me;

  const handlePick = useCallback(() => {
    onPick(id);
  }, [onPick, id]);
  const handleRemove = useCallback(() => {
    onRemove(id);
  }, [onRemove, id]);

  if (!account) {
    return null;
  }

  return (
    <li className='community-accounts__item'>
      <button
        type='button'
        className='community-accounts__pick'
        onClick={handlePick}
        disabled={disabled}
      >
        <Avatar account={account} size={46} />
        <span className='community-accounts__text'>
          <DisplayName account={account} variant='simple' />
          <span className='community-accounts__handle'>@{account.acct}</span>
        </span>
        {current && (
          <Icon
            id='check'
            icon={CheckIcon}
            className='community-accounts__check'
            aria-label={intl.formatMessage(messages.current)}
          />
        )}
      </button>
      {!current && (
        <IconButton
          title={intl.formatMessage(messages.remove, {
            name: `@${account.acct}`,
          })}
          icon='delete'
          iconComponent={DeleteIcon}
          onClick={handleRemove}
          disabled={disabled}
        />
      )}
    </li>
  );
};

// 계정 전환 창. 전환하면 화면 전체를 새로 열어 앞 계정의 내용이 남지 않게 한다.
const AccountSwitcher: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const titleId = useId();
  const [ids, setIds] = useState<string[]>();
  const [max, setMax] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const hasDraft = useAppSelector(
    (state) =>
      (state.compose.get('text') as string).trim().length > 0 ||
      (state.compose.get('media_attachments') as ImmutableList<unknown>).size >
        0,
  );

  const load = useCallback(() => {
    apiGetBrowserAccounts()
      .then(({ accounts, max: limit }) => {
        dispatch(importFetchedAccounts(accounts));
        setIds(accounts.map(({ id }) => id));
        setMax(limit);
      })
      .catch(() => {
        setFailed(true);
      });
  }, [dispatch]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRetry = useCallback(() => {
    setFailed(false);
    load();
  }, [load]);

  // 다른 탭에서 이미 계정을 바꿨거나 세션이 끊겼으면 요청이 거절된다.
  // 새로고침하면 지금 로그인된 계정으로 화면이 맞춰진다.
  const go = useCallback((request: Promise<{ redirect_to: string }>) => {
    setBusy(true);
    request
      .then(({ redirect_to }) => {
        window.location.assign(redirect_to);
      })
      .catch(() => {
        window.location.reload();
      });
  }, []);

  const handlePick = useCallback(
    (id: string) => {
      if (id === me) {
        onClose();
      } else {
        go(apiSwitchBrowserAccount(id));
      }
    },
    [go, onClose],
  );

  const handleRemove = useCallback((id: string) => {
    setBusy(true);
    apiRemoveBrowserAccount(id)
      .then(() => {
        setIds((current) => current?.filter((item) => item !== id));
        setBusy(false);
      })
      .catch(() => {
        window.location.reload();
      });
  }, []);

  const handleAdd = useCallback(() => {
    go(apiAddBrowserAccount());
  }, [go]);

  const handleAskLogOut = useCallback(() => {
    setConfirming(true);
  }, []);
  const handleCancelLogOut = useCallback(() => {
    setConfirming(false);
  }, []);
  const handleLogOut = useCallback(() => {
    go(apiLogOutBrowserAccounts());
  }, [go]);

  const full = !!ids && ids.length >= max;

  return (
    <div
      className='modal-root__modal community-accounts'
      role='dialog'
      aria-labelledby={titleId}
    >
      <div className='community-accounts__header'>
        <IconButton
          title={intl.formatMessage(messages.close)}
          icon='times'
          iconComponent={CloseIcon}
          onClick={onClose}
        />
        <h1 id={titleId}>
          <FormattedMessage
            id='community.accounts.title'
            defaultMessage='Switch accounts'
          />
        </h1>
      </div>

      <ul className='community-accounts__list'>
        {ids?.map((id) => (
          <AccountRow
            key={id}
            id={id}
            disabled={busy}
            onPick={handlePick}
            onRemove={handleRemove}
          />
        ))}
        {!ids && !failed && <LoadingIndicator />}
        {failed && (
          <li className='community-accounts__item'>
            <button
              type='button'
              className='community-accounts__pick'
              onClick={handleRetry}
            >
              <FormattedMessage
                id='community.accounts.error'
                defaultMessage='Could not load accounts. Try again'
              />
            </button>
          </li>
        )}
      </ul>

      <div className='community-accounts__footer'>
        {confirming ? (
          <>
            <p role='alert'>
              <FormattedMessage
                id='community.accounts.logout_all_message'
                defaultMessage='You will be logged out of {count, plural, one {# account} other {# accounts}} in this browser.'
                values={{ count: ids?.length ?? 0 }}
              />
            </p>
            <div className='community-accounts__confirm'>
              <button
                type='button'
                className='community-accounts__button'
                onClick={handleCancelLogOut}
                disabled={busy}
              >
                <FormattedMessage
                  id='community.accounts.cancel'
                  defaultMessage='Cancel'
                />
              </button>
              <button
                type='button'
                className='community-accounts__button community-accounts__button--danger'
                onClick={handleLogOut}
                disabled={busy}
              >
                <FormattedMessage
                  id='community.accounts.logout_all_confirm'
                  defaultMessage='Log out of all'
                />
              </button>
            </div>
          </>
        ) : (
          <>
            {hasDraft && (
              <p>
                <FormattedMessage
                  id='community.accounts.draft'
                  defaultMessage='Switching accounts discards the post you are writing.'
                />
              </p>
            )}
            <p>
              {full ? (
                <FormattedMessage
                  id='community.accounts.full'
                  defaultMessage='You can keep up to {max} accounts.'
                  values={{ max }}
                />
              ) : (
                <FormattedMessage
                  id='community.accounts.hint'
                  defaultMessage='Accounts stay in this browser until you remove them.'
                />
              )}
            </p>
            <button
              type='button'
              className='community-accounts__button'
              onClick={handleAdd}
              disabled={busy || !ids || full}
            >
              <FormattedMessage
                id='community.accounts.add'
                defaultMessage='Add an existing account'
              />
            </button>
            <button
              type='button'
              className='community-accounts__button community-accounts__button--danger community-accounts__button--plain'
              onClick={handleAskLogOut}
              disabled={busy || !ids}
            >
              <FormattedMessage
                id='community.accounts.logout_all'
                defaultMessage='Log out of all accounts'
              />
            </button>
          </>
        )}
      </div>
    </div>
  );
};

// eslint-disable-next-line import/no-default-export
export default AccountSwitcher;
