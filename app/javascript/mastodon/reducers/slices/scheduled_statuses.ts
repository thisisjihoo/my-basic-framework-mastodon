import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

import {
  apiDeleteScheduledStatus,
  apiGetScheduledStatuses,
  apiUpdateScheduledStatus,
} from '@/mastodon/api/scheduled_statuses';
import type { ApiScheduledStatusJSON } from '@/mastodon/api_types/scheduled_statuses';
import { createDataLoadingThunk } from '@/mastodon/store/typed_functions';

interface ScheduledStatusesState {
  // 아직 불러오지 않았으면 null
  items: ApiScheduledStatusJSON[] | null;
  fetchedAt: number;
  failed: boolean;
}

const initialState: ScheduledStatusesState = {
  items: null,
  fetchedAt: 0,
  failed: false,
};

// 늦게 게시될 글이 위
const sorted = (items: ApiScheduledStatusJSON[]) =>
  items.toSorted(
    (a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at),
  );

export const fetchScheduledStatuses = createDataLoadingThunk(
  'scheduledStatuses/fetch',
  () => apiGetScheduledStatuses(),
);

export const updateScheduledStatus = createDataLoadingThunk(
  'scheduledStatuses/update',
  ({ id, scheduledAt }: { id: string; scheduledAt: string }) =>
    apiUpdateScheduledStatus(id, scheduledAt),
);

export const deleteScheduledStatus = createDataLoadingThunk(
  'scheduledStatuses/delete',
  ({ id }: { id: string }) => apiDeleteScheduledStatus(id),
);

const scheduledStatusesSlice = createSlice({
  name: 'scheduledStatuses',
  initialState,
  reducers: {
    addScheduledStatus(state, action: PayloadAction<ApiScheduledStatusJSON>) {
      // 목록을 아직 열지 않았으면 열 때 불러온다.
      if (state.items) {
        state.items = sorted([
          ...state.items.filter(({ id }) => id !== action.payload.id),
          action.payload,
        ]);
      }
    },
  },
  extraReducers(builder) {
    builder
      .addCase(fetchScheduledStatuses.pending, (state) => {
        state.failed = false;
      })
      .addCase(fetchScheduledStatuses.fulfilled, (state, action) => {
        state.items = sorted(action.payload);
        state.fetchedAt = Date.now();
      })
      .addCase(fetchScheduledStatuses.rejected, (state) => {
        state.failed = true;
      })
      .addCase(updateScheduledStatus.fulfilled, (state, action) => {
        if (state.items) {
          state.items = sorted(
            state.items.map((item) =>
              item.id === action.payload.id ? action.payload : item,
            ),
          );
        }
      })
      .addCase(deleteScheduledStatus.fulfilled, (state, action) => {
        state.items =
          state.items?.filter(({ id }) => id !== action.meta.arg.id) ?? null;
      });
  },
});

export const scheduledStatuses = scheduledStatusesSlice.reducer;
export const { addScheduledStatus } = scheduledStatusesSlice.actions;
