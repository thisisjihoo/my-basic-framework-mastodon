import type { IntlShape } from 'react-intl';

import type { ApiAccountJSON } from 'mastodon/api_types/accounts';
import type { ApiChatRoomJSON } from 'mastodon/api_types/chat_rooms';

export const nameOf = (
  account: Pick<ApiAccountJSON, 'display_name' | 'username'>,
) => account.display_name.trim() || account.username;

// 방 이름 = 정한 이름, 없으면 나를 뺀 참여자 이름(운영 열람이면 참여자 모두). 아무도 안 남았으면 빈 문자열.
export const roomOthers = (room: ApiChatRoomJSON, myId: string | undefined) =>
  room.accounts.filter((account) => account.id !== myId);

export const roomTitle = (room: ApiChatRoomJSON, myId: string | undefined) => {
  const named = room.name?.trim() ?? '';

  return named.length > 0
    ? named
    : roomOthers(room, myId).map(nameOf).join(', ');
};

// 대화 검색: 방 이름이나 참여자 이름·아이디에 친 글자가 들어 있는 방
export const matchesRoom = (
  room: ApiChatRoomJSON,
  myId: string | undefined,
  query: string,
) => {
  const q = query.trim().toLowerCase();

  if (!q) {
    return true;
  }

  if (room.name?.toLowerCase().includes(q)) {
    return true;
  }

  return roomOthers(room, myId).some(
    (account) =>
      nameOf(account).toLowerCase().includes(q) ||
      account.acct.toLowerCase().includes(q),
  );
};

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

// 오늘이면 시각, 아니면 날짜
export const shortTime = (intl: IntlShape, value: string) => {
  const date = new Date(value);

  if (sameDay(date, new Date())) {
    return intl.formatTime(date, { hour: 'numeric', minute: '2-digit' });
  }

  return intl.formatDate(date, { month: 'short', day: 'numeric' });
};

// 카톡처럼 같은 사람이 같은 분에 이어 보낸 메시지는 한 묶음으로 본다.
// 묶음의 첫 메시지에만 이름을, 마지막 메시지에만 시각을 붙인다.
const minuteOf = (value: string) => Math.floor(Date.parse(value) / 60000);

export const sameRun = (
  a: { account: { id: string }; created_at: string } | undefined,
  b: { account: { id: string }; created_at: string } | undefined,
) =>
  !!a &&
  !!b &&
  a.account.id === b.account.id &&
  minuteOf(a.created_at) === minuteOf(b.created_at);
