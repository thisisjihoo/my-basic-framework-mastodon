import { IntlProvider } from 'react-intl';

import { fromJS, Map as ImmutableMap } from 'immutable';

import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { Router } from '@/mastodon/components/router';
import { useAppSelector } from 'mastodon/store';

import { Collapsible } from '../collapsible';
import { EditIndicator } from '../edit_indicator';
import { ReplyIndicator } from '../reply_indicator';
import { TextEffectBar } from '../text_effect_controls';

const dispatch = vi.fn();

vi.mock('mastodon/store', () => ({
  useAppSelector: vi.fn(),
  useAppDispatch: () => dispatch,
}));

vi.mock('mastodon/initial_state', () => ({ me: '1' }));

vi.mock('mastodon/hooks/useAccount', () => ({
  useAccount: () => ({ acct: 'admin', display_name: '운영' }),
}));

vi.mock('mastodon/components/avatar', () => ({
  Avatar: () => <span data-testid='avatar' />,
}));

vi.mock('mastodon/components/display_name', () => ({
  DisplayName: ({ account }: { account: { acct: string } }) => (
    <span>{account.acct}</span>
  ),
}));

vi.mock(
  'mastodon/features/notifications_v2/components/embedded_status_content',
  () => ({
    EmbeddedStatusContent: () => <p>원글 본문</p>,
  }),
);

vi.mock('mastodon/actions/compose', () => ({
  cancelReplyCompose: () => ({ type: 'CANCEL' }),
}));

const status = fromJS({
  id: '10',
  account: '2',
  spoiler_text: '',
  media_attachments: [{ id: 'm' }],
  poll: null,
  mentions: [
    { id: '1', acct: 'admin' },
    { id: '3', acct: 'chara_c' },
    { id: '2', acct: 'chara_a' },
  ],
});

const setState = (
  compose: Record<string, string | null>,
  overrides: Record<string, unknown> = {},
) => {
  const state = {
    compose: ImmutableMap(compose),
    statuses: ImmutableMap({ '10': status.merge(overrides) }),
    accounts: ImmutableMap({
      '1': { id: '1', acct: 'admin' },
      '2': { id: '2', acct: 'chara_a' },
    }),
  };
  vi.mocked(useAppSelector).mockImplementation((selector) =>
    // 테스트에 필요한 부분만 있는 가짜 상태
    selector(state as unknown as Parameters<typeof selector>[0]),
  );
};

const renderWithIntl = (ui: React.ReactElement) =>
  render(
    <IntlProvider locale='en'>
      <Router>{ui}</Router>
    </IntlProvider>,
  );

describe('ReplyIndicator', () => {
  beforeEach(() => {
    dispatch.mockClear();
  });

  it('shows the original author and who the reply goes to, without me', () => {
    setState({ in_reply_to: '10' });
    const { container } = renderWithIntl(<ReplyIndicator />);

    expect(container.querySelector('.community-reply__to')?.textContent).toBe(
      '@chara_a @chara_c',
    );
    expect(screen.getByText('원글 본문')).toBeTruthy();
    expect(container.querySelector('.community-reply__line')).toBeTruthy();
    expect(screen.getByText('Has attachments')).toBeTruthy();
  });

  it('leaves me out when replying to my own post', () => {
    setState({ in_reply_to: '10' }, { account: '1', mentions: fromJS([]) });
    const { container } = renderWithIntl(<ReplyIndicator />);

    expect(container.querySelector('.community-reply__to')).toBeNull();
    expect(
      container.querySelector('.community-compose-me__sub')?.textContent,
    ).toBe('@admin');
  });

  it('keeps a content-warned post folded until asked', () => {
    setState({ in_reply_to: '10' }, { spoiler_text: '스포일러' });
    renderWithIntl(<ReplyIndicator />);

    expect(screen.getByText(/Content warning: 스포일러/)).toBeTruthy();
    expect(screen.queryByText('원글 본문')).toBeNull();

    fireEvent.click(screen.getByText('Show content'));
    expect(screen.getByText('원글 본문')).toBeTruthy();
  });

  it('closes the reply', () => {
    setState({ in_reply_to: '10' });
    renderWithIntl(<ReplyIndicator />);
    fireEvent.click(screen.getByTitle('Close reply'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'CANCEL' });
  });

  it('renders nothing when not replying', () => {
    setState({ in_reply_to: null });
    const { container } = renderWithIntl(<ReplyIndicator />);
    expect(container.querySelector('.community-reply')).toBeNull();
  });
});

describe('EditIndicator', () => {
  it('shows the post before editing with its content warning', () => {
    setState({ id: '10' }, { spoiler_text: '스포일러' });
    const { container } = renderWithIntl(<EditIndicator />);

    expect(screen.getByText('Before edit')).toBeTruthy();
    expect(screen.getByText('Editing')).toBeTruthy();
    expect(container.querySelector('.community-edit__cw')?.textContent).toBe(
      'Content warning: 스포일러',
    );
  });

  it('renders nothing when not editing', () => {
    setState({ id: null });
    const { container } = renderWithIntl(<EditIndicator />);
    expect(container.querySelector('.community-edit')).toBeNull();
  });
});

describe('Collapsible', () => {
  it('offers "show more" only when the text is longer than four lines', () => {
    const spy = vi
      .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
      .mockReturnValue(500);
    renderWithIntl(<Collapsible>긴 글</Collapsible>);

    const toggle = screen.getByText('Show more');
    expect(
      document.querySelector('.community-collapsible--clamped'),
    ).toBeTruthy();

    fireEvent.click(toggle);
    expect(screen.getByText('Show less')).toBeTruthy();
    expect(
      document.querySelector('.community-collapsible--clamped'),
    ).toBeNull();
    spy.mockRestore();
  });

  it('shows no toggle for short text', () => {
    renderWithIntl(<Collapsible>짧은 글</Collapsible>);
    expect(screen.queryByText('Show more')).toBeNull();
  });
});

describe('TextEffectBar', () => {
  it('passes the effect and its sample text', () => {
    const onApply = vi.fn();
    renderWithIntl(<TextEffectBar onApply={onApply} />);

    fireEvent.click(screen.getByText('Strikethrough'));
    expect(onApply).toHaveBeenCalledWith('strike', 'struck text');
    expect(
      [...document.querySelectorAll('.community-effects__button')].map(
        (b) => b.textContent,
      ),
    ).toEqual([
      'Bold',
      'Italic',
      'Underline',
      'Strikethrough',
      'Code',
      'Quote',
    ]);
  });
});
