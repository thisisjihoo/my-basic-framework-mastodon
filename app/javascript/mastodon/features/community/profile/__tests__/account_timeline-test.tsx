import { IntlProvider } from 'react-intl';

import { MemoryRouter, Route } from 'react-router';

import type { List as ImmutableList } from 'immutable';
import { fromJS } from 'immutable';

import { act, render } from '@testing-library/react';

import { expandTimelineByKey } from '@/mastodon/actions/timelines_typed';
import AccountTimeline from '@/mastodon/features/account_timeline';
import { useAppSelector } from '@/mastodon/store';

interface ListProps {
  statusIds: ImmutableList<string>;
  featuredStatusIds?: ImmutableList<string>;
  lastId?: string;
}

const { visibility, list, dispatch } = vi.hoisted(() => ({
  visibility: { current: {} },
  list: { current: {} },
  dispatch: vi.fn(),
}));

vi.mock('@/mastodon/store', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAppSelector: vi.fn(),
  useAppDispatch: () => dispatch,
}));
vi.mock('@/mastodon/actions/timelines_typed', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  expandTimelineByKey: vi.fn((args: { key: string }) => args.key),
}));
vi.mock('@/mastodon/components/status_list', () => ({
  default: (props: object) => {
    list.current = props;
    return null;
  },
}));
vi.mock('@/mastodon/components/account_header', () => ({
  AccountHeader: () => null,
}));
vi.mock('../profile_column_header', () => ({
  ProfileColumnHeader: () => null,
}));
vi.mock('../empty_message', () => ({ ProfileEmptyMessage: () => null }));
vi.mock('../use_profile_visibility', () => ({
  useProfileVisibility: () => visibility.current,
}));
vi.mock('@/mastodon/hooks/useAccountId', () => ({ useAccountId: () => '2' }));
vi.mock('@/mastodon/hooks/useAccount', () => ({
  useAccount: () => ({ acct: 'a' }),
}));

const PINNED = 'account:2:1101';
let state: object;

const setState = (resetCount?: number) => {
  state = {
    timelines: fromJS({
      'account:2:11001': {
        items: ['30', '20', '10'],
        isLoading: false,
        resetCount,
      },
      'account:2:1100': { items: ['40', '30', '20', '10'], isLoading: false },
      [PINNED]: { items: ['10'], isLoading: false, resetCount },
    }),
  };
};

const tree = (path: string, withReplies: boolean) => (
  <MemoryRouter initialEntries={[path]}>
    <Route path={['/@:acct/tagged/:tagged', '/@:acct']}>
      <AccountTimeline multiColumn={false} withReplies={withReplies} />
    </Route>
  </MemoryRouter>
);

const show = (path: string, withReplies = false) => {
  const view = render(tree(path, withReplies));
  const { statusIds, featuredStatusIds, lastId } = list.current as ListProps;
  return {
    view,
    ids: statusIds.toArray(),
    pinned: featuredStatusIds?.toArray(),
    lastId,
  };
};

const requestedKeys = () =>
  vi.mocked(expandTimelineByKey).mock.calls.map(([{ key }]) => key);

describe('<AccountTimeline />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    visibility.current = {};
    setState();
    vi.mocked(useAppSelector).mockImplementation(
      (selector: (value: never) => unknown) => selector(state as never),
    );
  });

  it('게시물 탭: 고정 글은 위에 한 번만 나오고, 이어 받을 위치는 그대로다', () => {
    expect(show('/@a')).toMatchObject({
      ids: ['30', '20'],
      pinned: ['10'],
      lastId: '10',
    });
    expect(requestedKeys()).toContain('account:2:11001');
  });

  it('답글 탭: 전부 보이고 고정 글은 따로 나오지 않는다', () => {
    const { ids, pinned } = show('/@a', true);

    expect(ids).toEqual(['40', '30', '20', '10']);
    expect(pinned).toBeUndefined();
    expect(requestedKeys()).toContain('account:2:1100');
  });

  it('해시태그로 거른 주소는 공식 기본값으로 불러온다', () => {
    show('/@a/tagged/cat');

    expect(requestedKeys()).toContain('account:2:1000:cat');
  });

  it('차단한 계정이면 받아 둔 글이 있어도 보여 주지 않는다', () => {
    visibility.current = { forceEmpty: true };

    expect(show('/@a')).toMatchObject({ ids: [], pinned: undefined });
  });

  it('목록이 비워지면(팔로우 상태가 바뀜) 그때만 다시 불러온다', () => {
    const { view } = show('/@a');
    const before = requestedKeys().length;

    view.rerender(tree('/@a', false));
    expect(requestedKeys()).toHaveLength(before);

    act(() => {
      setState(1);
      view.rerender(tree('/@a', false));
    });
    expect(requestedKeys().slice(before).sort()).toEqual([
      'account:2:11001',
      PINNED,
    ]);
  });

  it('해시태그로 거른 주소에만 걸러 보는 중이라는 안내와 전체 보기가 있다', () => {
    const notice = (path: string) => {
      show(path);
      const { container } = render(
        <MemoryRouter>
          <IntlProvider locale='en' messages={{}}>
            {(list.current as { prepend: React.ReactNode }).prepend}
          </IntlProvider>
        </MemoryRouter>,
      );
      return [
        container.textContent,
        container.querySelector('a')?.getAttribute('href'),
      ];
    };

    expect(notice('/@a')).toEqual(['', undefined]);
    expect(notice('/@a/tagged/cat')).toEqual([
      'Only showing posts with #catShow all',
      '/@a',
    ]);

    visibility.current = { unavailable: true, forceEmpty: true };
    expect(notice('/@a/tagged/cat')).toEqual(['', undefined]);
  });
});
