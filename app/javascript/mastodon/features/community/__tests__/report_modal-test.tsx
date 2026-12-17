import { IntlProvider } from 'react-intl';

import { MemoryRouter } from 'react-router';

import { Provider } from 'react-redux';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { fetchRelationshipsSuccess } from '@/mastodon/actions/accounts';
import {
  importFetchedAccounts,
  importFetchedStatuses,
} from '@/mastodon/actions/importer';
import { fetchServer } from '@/mastodon/actions/server';
import { store } from '@/mastodon/store';
import {
  accountFactoryAPI,
  relationshipsFactoryAPI,
  statusFactoryAPI,
} from '@/testing/factories';

import ReportModal from '../report_modal';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock('@/mastodon/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => ({ post }),
  apiRequestGet: () => new Promise(() => undefined),
}));

const onClose = vi.fn();

const setRules = (rules: { id: string; text: string }[]) => {
  act(() => {
    store.dispatch({
      type: fetchServer.fulfilled.type,
      payload: { rules: rules.map((rule) => ({ hint: '', ...rule })) },
    });
  });
};

const renderModal = (statusId?: string) =>
  render(
    <Provider store={store}>
      <MemoryRouter>
        <IntlProvider locale='en' messages={{}}>
          <ReportModal accountId='2' statusId={statusId} onClose={onClose} />
        </IntlProvider>
      </MemoryRouter>
    </Provider>,
  );

const sendButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Send report' });

const pick = (name: RegExp) => {
  fireEvent.click(screen.getByRole('radio', { name }));
};

const send = async () => {
  await act(async () => {
    fireEvent.click(sendButton());
    await Promise.resolve();
  });
};

const sentReport = () =>
  post.mock.calls.find(([url]) => url === '/api/v1/reports')?.[1] as unknown;

describe('<ReportModal />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    post.mockResolvedValue({ data: {} });
    const account = accountFactoryAPI({ id: '2', acct: 'chara' });
    store.dispatch(importFetchedAccounts([account]));
    store.dispatch(
      importFetchedStatuses([
        statusFactoryAPI({ id: '10', account, text: 'A very bad post' }),
        statusFactoryAPI({
          id: '11',
          account,
          text: 'The hidden part',
          spoiler_text: 'Careful',
        }),
      ]),
    );
    store.dispatch(
      fetchRelationshipsSuccess({
        relationships: [relationshipsFactoryAPI({ id: '2' })],
      }),
    );
    setRules([]);
  });

  it('requires a reason before sending', () => {
    renderModal('10');

    expect(screen.getByText('A very bad post')).toBeTruthy();
    expect(sendButton().disabled).toBe(true);
    pick(/Spam/);
    expect(sendButton().disabled).toBe(false);
  });

  it('sends the post, reason and note, then offers to block', async () => {
    renderModal('10');
    pick(/Spam/);
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: ' ads ' },
    });
    await send();

    expect(sentReport()).toEqual({
      account_id: '2',
      status_ids: ['10'],
      comment: 'ads',
      category: 'spam',
      rule_ids: [],
    });
    expect(document.activeElement).toBe(screen.getByText('Report sent'));

    fireEvent.click(screen.getByRole('button', { name: 'Block @chara' }));
    expect(post).toHaveBeenCalledWith('/api/v1/accounts/2/block');
    expect(onClose).toHaveBeenCalled();
  });

  it('writes reasons the server does not know into the note', async () => {
    renderModal();
    pick(/want to see/);
    await send();

    expect(sentReport()).toMatchObject({
      status_ids: [],
      category: 'other',
      comment: '[I don’t want to see this]',
    });
  });

  it('sends a rule violation as a note when the server has no rules', async () => {
    renderModal('10');
    pick(/breaks the server rules/);
    await send();

    expect(sentReport()).toMatchObject({
      category: 'other',
      comment: '[It breaks the server rules]',
    });
  });

  it('asks which rules were broken when the server has rules', async () => {
    setRules([
      { id: '7', text: 'Be kind' },
      { id: '8', text: 'No ads' },
    ]);
    renderModal('10');
    pick(/breaks the server rules/);
    expect(sendButton().disabled).toBe(true);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Be kind' }));
    await send();

    expect(sentReport()).toMatchObject({
      category: 'violation',
      rule_ids: ['7'],
      comment: '',
    });
  });

  it('does not reveal a post behind a content warning', () => {
    renderModal('11');

    expect(screen.getByText('Content warning: Careful')).toBeTruthy();
    expect(screen.queryByText(/hidden part/)).toBeNull();
  });

  it('keeps the form and tells when sending failed', async () => {
    post.mockRejectedValueOnce(new Error('offline'));
    renderModal('10');
    pick(/Something else/);
    await send();

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: /Something else/ })
        .checked,
    ).toBe(true);
  });
});
