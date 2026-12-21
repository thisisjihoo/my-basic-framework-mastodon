import { apiCreateChatRoom } from 'mastodon/api/chat_rooms';
import type { ApiChatRoomJSON } from 'mastodon/api_types/chat_rooms';
import { browserHistory } from 'mastodon/components/router';

import { directCompose } from '../compose';

vi.mock('mastodon/api/chat_rooms', () => ({
  apiCreateChatRoom: vi.fn(),
}));

const createRoom = vi.mocked(apiCreateChatRoom);

// 커뮤 서버: 글·프로필 메뉴의 "님과 채팅"은 1:1 채팅방으로 간다(#70).
describe('directCompose', () => {
  beforeEach(() => {
    createRoom.mockReset();
    browserHistory.replace('/home');
  });

  it('그 사람과의 1:1 방을 만들거나 찾아서 채팅 화면으로 간다', async () => {
    createRoom.mockResolvedValue({ id: '42' } as ApiChatRoomJSON);
    const dispatch = vi.fn();

    directCompose({ id: '7' })(dispatch);

    expect(createRoom).toHaveBeenCalledWith(['7']);
    await vi.waitFor(() => {
      expect(browserHistory.location.pathname).toBe('/chats/42');
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('응답이 오기 전에 다른 화면으로 옮겼으면 끌고 가지 않는다', async () => {
    let respond: (room: ApiChatRoomJSON) => void = () => undefined;
    createRoom.mockReturnValue(
      new Promise((resolve) => {
        respond = resolve;
      }),
    );

    directCompose({ id: '7' })(vi.fn());
    browserHistory.push('/@someone/1');
    respond({ id: '42' } as ApiChatRoomJSON);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(browserHistory.location.pathname).toBe('/@someone/1');
  });

  it('방을 못 만들면(차단 등) 오류 알림을 띄운다', async () => {
    createRoom.mockRejectedValue(new Error('blocked'));
    const dispatch = vi.fn();

    directCompose({ id: '7' })(dispatch);

    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalledTimes(1);
    });
    expect(browserHistory.location.pathname).toBe('/home');
  });
});
