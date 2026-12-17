import {
  apiRequestDelete,
  apiRequestGet,
  apiRequestPatch,
  apiRequestPost,
} from 'mastodon/api';
import type { ApiAccountJSON } from 'mastodon/api_types/accounts';
import type { ApiCommunityGroupJSON } from 'mastodon/api_types/community_groups';

export const apiGetCommunityGroups = () =>
  apiRequestGet<ApiCommunityGroupJSON[]>('v1/community_groups');

export const apiCreateCommunityGroup = (name: string, accountIds: string[]) =>
  apiRequestPost<ApiCommunityGroupJSON>('v1/community_groups', {
    name,
    account_ids: accountIds,
  });

export const apiRenameCommunityGroup = (id: string, name: string) =>
  apiRequestPatch<ApiCommunityGroupJSON>(`v1/community_groups/${id}`, { name });

export const apiDeleteCommunityGroup = (id: string) =>
  apiRequestDelete(`v1/community_groups/${id}`);

// 운영 계정만 볼 수 있다(다른 사람에게는 서버가 403을 준다).
export const apiGetCommunityGroupMembers = (id: string) =>
  apiRequestGet<ApiAccountJSON[]>(`v1/community_groups/${id}/members`);

export const apiAddCommunityGroupMember = (id: string, accountId: string) =>
  apiRequestPost(`v1/community_groups/${id}/members`, {
    account_id: accountId,
  });

export const apiRemoveCommunityGroupMember = (id: string, accountId: string) =>
  apiRequestDelete(`v1/community_groups/${id}/members`, {
    account_id: accountId,
  });
