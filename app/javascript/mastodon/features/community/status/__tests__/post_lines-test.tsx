import { Map as ImmutableMap } from 'immutable';

import { useAppSelector } from '@/mastodon/store';
import { render, screen } from '@/testing/rendering';

import { PermissionNote } from '../permission_note';
import { ReplyToLine } from '../reply_to_line';

const { status } = vi.hoisted(() => ({
  status: { current: {} },
}));

vi.mock('@/mastodon/hooks/useStatus', () => ({
  useStatus: () => status.current,
}));

vi.mock('@/mastodon/store', () => ({ useAppSelector: vi.fn() }));

const withAccounts = (accounts: Record<string, { acct: string }>) => {
  vi.mocked(useAppSelector).mockImplementation(
    (selector: (state: never) => unknown) =>
      selector({ accounts: ImmutableMap(accounts) } as never),
  );
};

const reply = {
  account: '1',
  in_reply_to_id: '9',
  in_reply_to_account_id: '2',
  mentions: [{ id: '2', acct: 'chara_a' }],
};

describe('<ReplyToLine />', () => {
  beforeEach(() => {
    withAccounts({});
  });

  it('shows nothing on a post that is not a reply', () => {
    status.current = { ...reply, in_reply_to_id: null };
    const { container } = render(<ReplyToLine statusId='10' />);

    expect(container.innerHTML).toBe('');
  });

  it('links to the person replied to', () => {
    withAccounts({ '2': { acct: 'chara_b' } });
    status.current = reply;
    render(<ReplyToLine statusId='10' />);

    expect(
      screen.getByRole('link', { name: '@chara_b' }).getAttribute('href'),
    ).toBe('/@chara_b');
  });

  it('finds the name in the mentions when the account is not loaded', () => {
    status.current = reply;
    render(<ReplyToLine statusId='10' />);

    expect(screen.getByRole('link', { name: '@chara_a' })).toBeTruthy();
  });

  it('names everyone mentioned', () => {
    status.current = {
      ...reply,
      mentions: [...reply.mentions, { id: '3', acct: 'chara_c' }],
    };
    const { container } = render(<ReplyToLine statusId='10' />);

    expect(container.textContent).toBe('Reply to @chara_a, @chara_c');
  });

  it('does not name anyone when the person is unknown', () => {
    status.current = { ...reply, mentions: [] };
    render(<ReplyToLine statusId='10' />);

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Replied in thread')).toBeTruthy();
  });

  it('marks a reply to myself as a continued thread', () => {
    status.current = { ...reply, in_reply_to_account_id: '1', mentions: [] };
    render(<ReplyToLine statusId='10' />);

    expect(screen.getByText('Continued thread')).toBeTruthy();
  });
});

describe('<PermissionNote />', () => {
  it('only appears on posts seen with the permission', () => {
    status.current = {};
    const { container, rerender } = render(<PermissionNote statusId='10' />);
    expect(container.innerHTML).toBe('');

    status.current = { viewed_by_permission: true };
    rerender(<PermissionNote statusId='11' />);
    expect(
      screen.getByText('Viewed with your permission to see all posts'),
    ).toBeTruthy();
  });
});
