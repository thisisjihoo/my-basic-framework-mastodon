import type { ApiAccountJSON } from 'mastodon/api_types/accounts';
import type { ApiChatRoomJSON } from 'mastodon/api_types/chat_rooms';

import { matchesRoom, nameOf, roomTitle } from '../utils';

const account = (id: string, username: string, displayName = '') =>
  ({
    id,
    username,
    acct: username,
    display_name: displayName,
  }) as ApiAccountJSON;

const room = (accounts: ApiAccountJSON[]) =>
  ({ id: '1', accounts }) as ApiChatRoomJSON;

describe('community chat utils', () => {
  const me = account('1', 'me', '나');
  const alice = account('2', 'alice', '앨리스');
  const bob = account('3', 'bob');

  it('이름이 없으면 아이디를 쓴다', () => {
    expect(nameOf(alice)).toBe('앨리스');
    expect(nameOf(bob)).toBe('bob');
  });

  it('방 이름은 나를 뺀 참여자 이름이다', () => {
    expect(roomTitle(room([me, alice, bob]), '1')).toBe('앨리스, bob');
    // 운영 열람(참여자가 아님)이면 모두
    expect(roomTitle(room([alice, bob]), '9')).toBe('앨리스, bob');
  });

  it('대화 검색은 참여자 이름과 아이디로 찾는다', () => {
    const target = room([me, alice]);

    expect(matchesRoom(target, '1', '')).toBe(true);
    expect(matchesRoom(target, '1', '앨리')).toBe(true);
    expect(matchesRoom(target, '1', 'ALI')).toBe(true);
    expect(matchesRoom(target, '1', 'bob')).toBe(false);
    // 내 이름으로는 찾지 않는다
    expect(matchesRoom(target, '1', '나')).toBe(false);
  });
});
