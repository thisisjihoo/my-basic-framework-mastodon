import { Provider } from 'react-redux';

import { changeCompose } from '@/mastodon/actions/compose';
import { store } from '@/mastodon/store';
import { accountFactoryAPI } from '@/testing/factories';
import { fireEvent, render, screen, waitFor } from '@/testing/rendering';

import AccountSwitcher from '..';

const request = vi.hoisted(() => vi.fn());

vi.mock('@/mastodon/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => ({ request }),
}));

vi.mock('@/mastodon/initial_state', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  me: '1',
}));

const accounts = [
  accountFactoryAPI({ id: '1', acct: 'alice', username: 'alice' }),
  accountFactoryAPI({ id: '2', acct: 'bob', username: 'bob' }),
];

const onClose = vi.fn();
const assign = vi.fn();
const reload = vi.fn();

const open = async (max = 10) => {
  request.mockResolvedValueOnce({ data: { accounts, max } });
  render(
    <Provider store={store}>
      <AccountSwitcher onClose={onClose} />
    </Provider>,
  );
  await screen.findByText('@bob');
};

describe('<AccountSwitcher />', () => {
  beforeEach(() => {
    request.mockReset();
    onClose.mockReset();
    assign.mockReset();
    reload.mockReset();
    vi.stubGlobal('location', { assign, reload, href: 'http://localhost/' });
    store.dispatch(changeCompose('') as never);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('switches to the chosen account and reopens the page', async () => {
    await open();
    request.mockResolvedValueOnce({ data: { redirect_to: '/' } });
    fireEvent.click(screen.getByText('@bob'));

    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: 'put', url: '/auth/accounts/2' }),
    );
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('/');
    });
  });

  it('just closes when the current account is chosen', async () => {
    await open();
    fireEvent.click(screen.getByText('@alice'));

    expect(onClose).toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('reloads when the request is refused', async () => {
    await open();
    request.mockRejectedValueOnce(new Error('422'));
    fireEvent.click(screen.getByText('@bob'));

    await waitFor(() => {
      expect(reload).toHaveBeenCalled();
    });
  });

  it('removes only other accounts', async () => {
    await open();
    expect(screen.queryByRole('button', { name: 'Remove @alice' })).toBeNull();

    request.mockResolvedValueOnce({ data: { redirect_to: '/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove @bob' }));

    await waitFor(() => {
      expect(screen.queryByText('@bob')).toBeNull();
    });
    expect(assign).not.toHaveBeenCalled();
  });

  it('asks before logging out of all accounts', async () => {
    await open();
    fireEvent.click(
      screen.getByRole('button', { name: 'Log out of all accounts' }),
    );
    expect(request).toHaveBeenCalledTimes(1);

    request.mockResolvedValueOnce({ data: { redirect_to: '/auth/sign_in' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log out of all' }));
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: 'delete', url: '/auth/accounts' }),
    );
  });

  it('does not add accounts beyond the limit, and warns about a draft', async () => {
    store.dispatch(changeCompose('쓰던 글') as never);
    await open(2);

    const add = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Add an existing account',
    });
    expect(add.disabled).toBe(true);
    expect(screen.getByText(/discards the post/)).toBeTruthy();
  });
});
