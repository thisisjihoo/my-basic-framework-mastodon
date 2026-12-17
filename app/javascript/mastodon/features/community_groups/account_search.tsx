import { useCallback, useRef, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { useDebouncedCallback } from 'use-debounce';

import { importFetchedAccounts } from 'mastodon/actions/importer';
import { apiRequestGet } from 'mastodon/api';
import type { ApiAccountJSON } from 'mastodon/api_types/accounts';
import { AccountRow } from 'mastodon/features/community/profile/account_row';
import { useAppDispatch } from 'mastodon/store';

const messages = defineMessages({
  placeholderAdd: {
    id: 'community.groups.search_add',
    defaultMessage: 'Search accounts to add',
  },
  placeholderRemove: {
    id: 'community.groups.search_remove',
    defaultMessage: 'Search accounts to remove',
  },
  placeholderNew: {
    id: 'community.groups.search_new',
    defaultMessage: 'Search accounts for the group',
  },
});

// 계정 검색과 결과. 이미 구성원인지는 결과에 드러내지 않는다.
// 운영 계정 화면에서만 excludeIds로 구성원을 결과에서 뺀다.
export const AccountSearch: React.FC<{
  mode: 'new' | 'add' | 'remove';
  excludeIds?: string[];
  children: (accountId: string) => React.ReactNode;
}> = ({ mode, excludeIds = [], children }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<string[] | null>(null);
  const latest = useRef('');

  const search = useDebouncedCallback((q: string) => {
    apiRequestGet<ApiAccountJSON[]>('v1/accounts/search', {
      q,
      resolve: false,
      limit: 20,
    })
      .then((accounts) => {
        if (latest.current !== q) return;
        dispatch(importFetchedAccounts(accounts));
        setResults(accounts.map(({ id }) => id));
      })
      .catch(() => {
        if (latest.current === q) setResults([]);
      });
  }, 300);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const q = e.target.value.trim();
      setQuery(e.target.value);
      latest.current = q;

      if (q) {
        search(q);
      } else {
        search.cancel();
        setResults(null);
      }
    },
    [search],
  );

  const label = intl.formatMessage(
    {
      new: messages.placeholderNew,
      add: messages.placeholderAdd,
      remove: messages.placeholderRemove,
    }[mode],
  );
  const visible = results?.filter((id) => !excludeIds.includes(id));

  return (
    <>
      <div className='community-groups__section'>
        <input
          type='search'
          className='community-groups__field'
          value={query}
          placeholder={label}
          aria-label={label}
          onChange={handleChange}
        />
      </div>

      {visible?.map((id) => (
        <AccountRow key={id} accountId={id}>
          {children(id)}
        </AccountRow>
      ))}

      {visible?.length === 0 && (
        <p className='community-groups__empty'>
          <FormattedMessage
            id='community.groups.no_results'
            defaultMessage='No accounts found.'
          />
        </p>
      )}
    </>
  );
};
