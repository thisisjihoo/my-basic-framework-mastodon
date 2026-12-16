import { FollowButton } from '@/mastodon/components/follow_button';
import { useAppSelector } from '@/mastodon/store';
import { render, screen } from '@/testing/rendering';

vi.mock('mastodon/store', () => ({
  useAppSelector: vi.fn(),
  useAppDispatch: () => vi.fn(),
}));
vi.mock('@/mastodon/features/ui/hooks/useBreakpoint', () => ({
  useBreakpoint: () => false,
}));
vi.mock('mastodon/initial_state', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  me: '1',
}));

const button = (
  relationship: Record<string, boolean>,
  {
    labelLength = 'state',
    locked = false,
  }: { labelLength?: 'state' | 'long'; locked?: boolean } = {},
) => {
  vi.mocked(useAppSelector).mockImplementation(
    (selector: (state: never) => unknown) =>
      selector({
        accounts: new Map([['2', { id: '2', locked }]]),
        relationships: new Map([['2', relationship]]),
      } as never),
  );
  const { unmount } = render(
    <FollowButton accountId='2' labelLength={labelLength} />,
  );
  const element = screen.getByRole('button');
  const result = {
    text: element.textContent,
    title: element.getAttribute('title'),
    secondary: element.classList.contains('button-secondary'),
  };
  unmount();
  return result;
};

describe('<FollowButton labelLength="state" />', () => {
  it('지금 상태를 보여 준다', () => {
    expect(button({}).text).toBe('Follow');
    expect(button({}, { locked: true }).text).toBe('Follow');
    expect(button({ followed_by: true }).text).toBe('Follow');
    expect(button({ following: true })).toEqual({
      text: 'Following',
      title: 'Unfollow',
      secondary: true,
    });
    expect(button({ requested: true })).toEqual({
      text: 'Pending',
      title: 'Cancel request',
      secondary: true,
    });
    expect(button({ blocking: true })).toEqual({
      text: 'Unblock',
      title: null,
      secondary: false,
    });
  });

  it('다른 화면의 버튼 문구는 그대로다', () => {
    const long = { labelLength: 'long' } as const;

    expect(button({ following: true }, long).text).toBe('Unfollow');
    expect(button({ requested: true }, long).text).toBe('Cancel request');
    expect(button({}, { ...long, locked: true }).text).toBe(
      'Request to follow',
    );
    expect(button({ blocking: true }, long).secondary).toBe(true);
  });
});
