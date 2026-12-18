import type { ApiAccountJSON } from './accounts';

// 서버의 REST::ChatMessageSerializer
export interface ApiChatMessageJSON {
  id: string;
  // 앞에 붙은 받는 사람 @아이디를 뺀 글자
  text: string;
  created_at: string;
  // 아직 안 읽은 참여자 수. 내가 읽음 표시를 껐으면 null
  unread_count: number | null;
  account: ApiAccountJSON;
}

// 서버의 REST::ChatRoomSerializer
export interface ApiChatRoomJSON {
  id: string;
  group: boolean;
  // 내가 이 방의 참여자인가(운영 열람이면 false)
  member: boolean;
  unread: boolean;
  last_message: {
    id: string;
    account_id: string;
    text: string;
    created_at: string;
  } | null;
  last_message_at: string | null;
  created_at: string;
  // 지금 남아 있는 참여자(나 포함)
  accounts: ApiAccountJSON[];
}
