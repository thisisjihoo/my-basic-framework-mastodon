import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

import { apiGetChatUnreadCount } from '@/mastodon/api/chat_rooms';
import { createDataLoadingThunk } from '@/mastodon/store/typed_functions';

// 커뮤 서버: 채팅. 방 내용은 화면이 API로 직접 불러오고, 여기에는 배지 숫자와
// 실시간으로 바뀐 방(화면이 보고 다시 불러온다)만 둔다.
interface ChatsState {
  // 안 읽은 메시지가 있는 방 수(왼쪽 메뉴 배지)
  unreadCount: number;
  // 실시간 알림을 받을 때마다 늘어난다
  seq: number;
  // 방마다 마지막으로 바뀐 때의 seq
  changed: Record<string, number>;
}

const initialState: ChatsState = { unreadCount: 0, seq: 0, changed: {} };

export const fetchChatUnreadCount = createDataLoadingThunk(
  'chats/fetchUnreadCount',
  () => apiGetChatUnreadCount(),
  { useLoadingBar: false },
);

const chatsSlice = createSlice({
  name: 'chats',
  initialState,
  reducers: {
    chatRoomChanged(state, action: PayloadAction<{ roomId: string }>) {
      state.seq += 1;
      state.changed[action.payload.roomId] = state.seq;
    },
  },
  extraReducers(builder) {
    builder.addCase(fetchChatUnreadCount.fulfilled, (state, action) => {
      state.unreadCount = action.payload.count;
    });
  },
});

export const { chatRoomChanged } = chatsSlice.actions;
export const chats = chatsSlice.reducer;
