import { IntlProvider } from 'react-intl';

import { MemoryRouter } from 'react-router';

import { render } from '@testing-library/react';

import { IdentityContext } from '@/mastodon/identity_context';
import { useAppSelector } from '@/mastodon/store';

import { ProfileEmptyMessage } from '../empty_message';

const ADMINISTRATOR = 1;
const VIEW_ALL_CONTENT = 1 << 30;
const MANAGE_USERS = 1 << 10;

vi.mock('@/mastodon/store', () => ({
  useAppSelector: vi.fn(),
  useAppDispatch: () => vi.fn(),
}));

const { account, relationship, visibility } = vi.hoisted(() => ({
  account: { current: {} },
  relationship: { current: {} },
  visibility: { current: {} },
}));

vi.mock('@/mastodon/hooks/useAccount', () => ({
  useAccount: () => account.current,
}));
vi.mock('@/mastodon/hooks/useAccountId', () => ({
  useCurrentAccountId: () => '1',
}));
vi.mock('@/mastodon/hooks/useRelationship', () => ({
  useRelationship: () => relationship.current,
}));
vi.mock('@/mastodon/hooks/useAccountVisibility', () => ({
  useAccountVisibility: () => visibility.current,
}));
vi.mock('@/mastodon/components/limited_account_hint', () => ({
  LimitedAccountHint: () => 'hidden account',
}));

const LOCKED = 'Follow this account to see their posts.';
const BLOCKED = 'You blocked this account.';
const EMPTY = 'No posts yet.';

const message = ({ accountId = '2', permissions = 0 } = {}) => {
  vi.mocked(useAppSelector).mockImplementation(
    (selector: (state: never) => unknown) =>
      selector({
        relationships: new Map([['2', relationship.current]]),
      } as never),
  );

  return render(
    <MemoryRouter>
      <IntlProvider locale='en' messages={{}}>
        <IdentityContext.Provider
          value={{
            signedIn: true,
            accountId: '1',
            disabledAccountId: undefined,
            permissions,
          }}
        >
          <ProfileEmptyMessage accountId={accountId} />
        </IdentityContext.Provider>
      </IntlProvider>
    </MemoryRouter>,
  ).container.textContent;
};

describe('<ProfileEmptyMessage />', () => {
  beforeEach(() => {
    account.current = { locked: true };
    relationship.current = {};
    visibility.current = {};
  });

  it('비공개 계정을 팔로우하지 않으면(대기 중 포함) 팔로우하라고 알린다', () => {
    expect(message()).toBe(LOCKED);

    relationship.current = { requested: true };
    expect(message()).toBe(LOCKED);
  });

  it('공개 계정, 팔로우한 계정, 내 계정은 글이 없다고만 알린다', () => {
    expect(message({ accountId: '1' })).toBe(EMPTY);

    relationship.current = { following: true };
    expect(message()).toBe(EMPTY);

    relationship.current = {};
    account.current = { locked: false };
    expect(message()).toBe(EMPTY);
  });

  it('열람 권한자와 소유자에게는 팔로우하라고 하지 않는다', () => {
    expect(message({ permissions: VIEW_ALL_CONTENT })).toBe(EMPTY);
    expect(message({ permissions: ADMINISTRATOR })).toBe(EMPTY);
    expect(message({ permissions: MANAGE_USERS })).toBe(LOCKED);
  });

  it('내가 차단한 계정이면 차단했다고 알린다', () => {
    relationship.current = { blocking: true };
    expect(message()).toBe(BLOCKED);
    expect(message({ permissions: ADMINISTRATOR })).toBe(BLOCKED);
  });

  it('정지·숨김 계정은 공식 문구를 먼저 보여 준다', () => {
    relationship.current = { blocking: true };
    visibility.current = { suspended: true };
    expect(message()).toBe('Account suspended');

    visibility.current = { hidden: true };
    expect(message()).toBe('hidden account');
  });

  it('나를 차단한 계정은 소유자만 무시한다', () => {
    visibility.current = { blockedBy: true };
    expect(message()).toBe('Profile unavailable');
    expect(message({ permissions: VIEW_ALL_CONTENT })).toBe(
      'Profile unavailable',
    );
    expect(message({ permissions: ADMINISTRATOR })).toBe(EMPTY);
  });
});
