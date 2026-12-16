import { IntlProvider } from 'react-intl';

import { Provider } from 'react-redux';

import { fireEvent, render, screen } from '@testing-library/react';

import { importFetchedAccounts } from '@/mastodon/actions/importer';
import { browserHistory, Router } from '@/mastodon/components/router';
import { IdentityContext } from '@/mastodon/identity_context';
import { store } from '@/mastodon/store';
import { accountFactoryAPI } from '@/testing/factories';

import { ProfileColumnHeader } from '../profile_column_header';

vi.mock('@/mastodon/initial_state', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  searchEnabled: true,
}));

const ignoreError = () => undefined;

const show = (withHandle: boolean) =>
  render(
    <Provider store={store}>
      <IntlProvider locale='en' onError={ignoreError}>
        <IdentityContext.Provider
          value={{
            signedIn: true,
            accountId: '1',
            disabledAccountId: undefined,
            permissions: 0,
          }}
        >
          <Router>
            <ProfileColumnHeader accountId='900' withHandle={withHandle} />
          </Router>
        </IdentityContext.Provider>
      </IntlProvider>
    </Provider>,
  );

describe('이 계정의 게시물 검색', () => {
  beforeEach(() => {
    (store.dispatch as (action: unknown) => unknown)(
      importFetchedAccounts([
        accountFactoryAPI({ id: '900', acct: 'chara_a', username: 'chara_a' }),
      ]),
    );
  });

  it('누르면 그 사람의 글만 찾는 검색 화면으로 간다', () => {
    show(false);
    fireEvent.click(screen.getByLabelText('Search posts from this account'));

    const { pathname, search } = browserHistory.location;
    const params = new URLSearchParams(search);
    expect(pathname).toBe('/search');
    expect(params.get('q')).toBe('from:@chara_a');
    expect(params.get('type')).toBe('statuses');
  });

  it('팔로워/팔로잉 화면에는 없다', () => {
    show(true);
    expect(screen.queryByLabelText('Search posts from this account')).toBe(
      null,
    );
  });
});
