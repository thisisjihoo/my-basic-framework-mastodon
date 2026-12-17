import { createSlice } from '@reduxjs/toolkit';

import {
  apiDeleteCommunityGroup,
  apiGetCommunityGroups,
} from '@/mastodon/api/community_groups';
import type { ApiCommunityGroupJSON } from '@/mastodon/api_types/community_groups';
import { createDataLoadingThunk } from '@/mastodon/store/typed_functions';

interface CommunityGroupsState {
  // 아직 불러오지 않았거나 그룹 관리 권한이 없으면 null
  items: ApiCommunityGroupJSON[] | null;
  failed: boolean;
}

const initialState: CommunityGroupsState = { items: null, failed: false };

const sorted = (items: ApiCommunityGroupJSON[]) =>
  items.toSorted((a, b) => a.name.localeCompare(b.name));

export const fetchCommunityGroups = createDataLoadingThunk(
  'communityGroups/fetch',
  () => apiGetCommunityGroups(),
  { useLoadingBar: false },
);

export const deleteCommunityGroup = createDataLoadingThunk(
  'communityGroups/delete',
  ({ id }: { id: string }) => apiDeleteCommunityGroup(id),
);

const communityGroupsSlice = createSlice({
  name: 'communityGroups',
  initialState,
  reducers: {},
  extraReducers(builder) {
    builder
      .addCase(fetchCommunityGroups.fulfilled, (state, action) => {
        state.items = sorted(action.payload);
        state.failed = false;
      })
      .addCase(fetchCommunityGroups.rejected, (state) => {
        state.failed = true;
      })
      .addCase(deleteCommunityGroup.fulfilled, (state, action) => {
        state.items =
          state.items?.filter(({ id }) => id !== action.meta.arg.id) ?? null;
      });
  },
});

export const communityGroups = communityGroupsSlice.reducer;
