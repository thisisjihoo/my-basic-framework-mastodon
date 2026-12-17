import { fromJS } from 'immutable';
import { Provider } from 'react-redux';

import { fireEvent, render, screen, waitFor } from '@/testing/rendering';
import {
  changeCompose,
  cancelReplyCompose,
  submitCompose,
} from 'mastodon/actions/compose';
import { changeComposeSchedule } from 'mastodon/actions/compose_typed';
import { store } from 'mastodon/store';

import { ScheduleBox, ScheduleButton } from '../schedule_controls';
import { inOneHour, toScheduleParts } from '../schedule_time';

const request = vi.hoisted(() => vi.fn());

vi.mock('@/mastodon/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: () => ({ request }),
}));

const getSchedule = () =>
  (
    store.getState().compose.get('schedule') as {
      toObject: () => unknown;
    } | null
  )?.toObject() ?? null;

const submit = () => {
  store.dispatch(submitCompose() as never);
};

describe('scheduling a post', () => {
  beforeEach(() => {
    request.mockReset();
    store.dispatch(cancelReplyCompose() as never);
    store.dispatch(changeCompose('나중에 올릴 글') as never);
  });

  it('turns scheduling on and off with the button', () => {
    render(
      <Provider store={store}>
        <ScheduleButton />
        <ScheduleBox />
      </Provider>,
    );
    expect(screen.queryByRole('group')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    expect(screen.getByRole('group')).toBeTruthy();
    expect(getSchedule()).toEqual(inOneHour(Date.now()));

    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2020-01-01' },
    });
    expect(screen.getByText(/more than 5 minutes/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    expect(getSchedule()).toBeNull();
  });

  it('sends the Korean time and clears the form', async () => {
    request.mockResolvedValue({
      data: { id: '1', scheduled_at: '2099-01-01T00:00:00.000Z' },
    });
    store.dispatch(
      changeComposeSchedule({ date: '2099-01-01', time: '09:00' }),
    );
    submit();

    const [{ data }] = request.mock.calls[0] as [{ data: object }];
    expect(data).toMatchObject({
      status: '나중에 올릴 글',
      scheduled_at: '2099-01-01T00:00:00.000Z',
    });

    await waitFor(() => {
      expect(store.getState().compose.get('text')).toBe('');
    });
    expect(getSchedule()).toBeNull();
    expect(store.getState().compose.get('is_submitting')).toBe(false);
  });

  // 서버는 지난 시각이 오면 바로 게시해 버린다.
  it('does not send a time that is too soon', () => {
    store.dispatch(changeComposeSchedule(toScheduleParts(Date.now())));
    submit();
    expect(request).not.toHaveBeenCalled();

    store.dispatch(changeComposeSchedule({ date: '', time: '' }));
    submit();
    expect(request).not.toHaveBeenCalled();
  });

  it('turns scheduling off when a reply starts', () => {
    store.dispatch(changeComposeSchedule(inOneHour(Date.now())));
    store.dispatch({
      type: 'COMPOSE_REPLY',
      status: fromJS({
        id: '5',
        account: { id: '2', acct: 'bob' },
        mentions: [],
        visibility: 'private',
        language: 'ko',
        spoiler_text: '',
      }),
    });
    expect(getSchedule()).toBeNull();
  });
});
