import { apiRequestGet, apiRequestPost } from 'mastodon/api';
import type { ApiAccountJSON } from 'mastodon/api_types/accounts';
import type {
  ApiChatMessageJSON,
  ApiChatRoomJSON,
} from 'mastodon/api_types/chat_rooms';

// 커뮤 서버: 채팅. 참여자인지는 서버가 검사한다(아니면 404).

export const apiGetChatRooms = (all = false) =>
  apiRequestGet<ApiChatRoomJSON[]>('v1/chat_rooms', all ? { all: true } : {});

export const apiGetChatRoom = (id: string) =>
  apiRequestGet<ApiChatRoomJSON>(`v1/chat_rooms/${id}`);

// name은 단체 방 이름(비우면 참여자 이름으로 보인다)
export const apiCreateChatRoom = (accountIds: string[], name?: string) =>
  apiRequestPost<ApiChatRoomJSON>('v1/chat_rooms', {
    account_ids: accountIds,
    name,
  });

export const apiGetChatMessages = (
  id: string,
  params: { max_id?: string; min_id?: string } = {},
) =>
  apiRequestGet<ApiChatMessageJSON[]>(`v1/chat_rooms/${id}/messages`, params);

export const apiSendChatMessage = (id: string, text: string) =>
  apiRequestPost<ApiChatMessageJSON>(`v1/chat_rooms/${id}/messages`, { text });

// lastReadId: 화면이 보여 준 마지막 메시지. 그 뒤에 온 메시지는 읽음으로 치지 않는다.
export const apiReadChatRoom = (id: string, lastReadId: string) =>
  apiRequestPost(`v1/chat_rooms/${id}/read`, { last_read_id: lastReadId });

export const apiLeaveChatRoom = (id: string) =>
  apiRequestPost(`v1/chat_rooms/${id}/leave`);

export const apiGetChatUnreadCount = () =>
  apiRequestGet<{ count: number }>('v1/chat_rooms/unread_count');

// 새 채팅에서 고를 이 서버 사람(이름이 친 글자로 시작하는 사람)
export const apiSearchChatAccounts = (q: string) =>
  apiRequestGet<ApiAccountJSON[]>('v1/mention_suggestions', { q, limit: 80 });
