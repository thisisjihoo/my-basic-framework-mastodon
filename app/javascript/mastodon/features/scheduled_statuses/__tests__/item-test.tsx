import { Provider } from 'react-redux';

import type { ApiScheduledStatusJSON } from '@/mastodon/api_types/scheduled_statuses';
import { store } from '@/mastodon/store';
import { fireEvent, render, screen, waitFor } from '@/testing/rendering';

import { ScheduledStatusItem } from '../item';

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));

vi.mock('@/mastodon/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiRequestGet: get,
  apiRequestPut: put,
}));

const item: ApiScheduledStatusJSON = {
  id: '1',
  scheduled_at: '2099-01-01T00:00:00.000Z',
  content: '<p>좋은 <strong>아침</strong></p>',
  params: {
    text: '좋은 **아침**',
    spoiler_text: null,
    visibility: 'private',
    in_reply_to_id: null,
    quoted_status_id: null,
    community_group_name: null,
    poll: null,
  },
  media_attachments: [],
};

const renderItem = (fetchedAt = 0) =>
  render(
    <Provider store={store}>
      <ScheduledStatusItem item={item} fetchedAt={fetchedAt} />
    </Provider>,
  );

describe('<ScheduledStatusItem />', () => {
  beforeEach(() => {
    get.mockReset().mockResolvedValue([]);
    put.mockReset().mockResolvedValue(item);
  });

  it('shows the Korean time, visibility and formatted text', () => {
    renderItem();

    expect(screen.getByText(/January 1 09:00 · Followers/)).toBeTruthy();
    expect(screen.getByText('아침').tagName).toBe('STRONG');
    expect(screen.queryByText(/could not be posted/)).toBeNull();
  });

  it('tells when a post could not be published', () => {
    renderItem(Date.parse('2099-01-01T00:11:00.000Z'));
    expect(screen.getByText(/could not be posted/)).toBeTruthy();
  });

  it('changes the time', async () => {
    renderItem();
    fireEvent.click(screen.getByRole('button', { name: 'Change time' }));

    fireEvent.change(screen.getByLabelText('Time'), {
      target: { value: '21:30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(put).toHaveBeenCalledWith('v1/scheduled_statuses/1', {
      scheduled_at: '2099-01-01T12:30:00.000Z',
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Change time' })).toBeTruthy();
    });
  });

  it('refuses a past time', () => {
    renderItem();
    fireEvent.click(screen.getByRole('button', { name: 'Change time' }));
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2020-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(put).not.toHaveBeenCalled();
  });

  it('asks before deleting', () => {
    renderItem();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(store.getState().modal.get('stack').first()?.get('modalType')).toBe(
      'CONFIRM',
    );
  });
});
