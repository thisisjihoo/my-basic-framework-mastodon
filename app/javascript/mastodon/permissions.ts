export const PERMISSION_ADMINISTRATOR = 0x0000000000000001;
// 커뮤 서버: 역할 권한 view_all_content(모든 글·DM·채팅 열람)
export const PERMISSION_VIEW_ALL_CONTENT = 0x0000000040000000;
// 커뮤 서버: 역할 권한 manage_community_groups(그룹 관리)
export const PERMISSION_MANAGE_COMMUNITY_GROUPS = 0x0000000020000000;
// 커뮤 서버: 역할 권한 create_group_chats(그룹 채팅 만들기)
export const PERMISSION_CREATE_GROUP_CHATS = 0x0000000010000000;
export const PEMRISSION_VIEW_FEEDS = 0x0000000000100000;
export const PERMISSION_INVITE_USERS = 0x0000000000010000;
export const PERMISSION_MANAGE_USERS = 0x0000000000000400;
export const PERMISSION_MANAGE_TAXONOMIES = 0x0000000000000100;
export const PERMISSION_MANAGE_FEDERATION = 0x0000000000000020;

export const PERMISSION_MANAGE_REPORTS = 0x0000000000000010;
export const PERMISSION_VIEW_DASHBOARD = 0x0000000000000008;

// These helpers don't quite align with the names/categories in UserRole,
// but are likely "good enough" for the use cases at present.
//
// See: https://docs.joinmastodon.org/entities/Role/#permission-flags

export function canViewAdminDashboard(permissions: number) {
  return (
    (permissions & PERMISSION_VIEW_DASHBOARD) === PERMISSION_VIEW_DASHBOARD
  );
}

export function canManageReports(permissions: number) {
  return (
    (permissions & PERMISSION_MANAGE_REPORTS) === PERMISSION_MANAGE_REPORTS
  );
}

export const canViewFeed = (
  signedIn: boolean,
  permissions: number,
  setting: 'public' | 'authenticated' | 'disabled' | undefined,
) => {
  switch (setting) {
    case 'public':
      return true;
    case 'authenticated':
      return signedIn;
    case 'disabled':
    default:
      return (permissions & PEMRISSION_VIEW_FEEDS) === PEMRISSION_VIEW_FEEDS;
  }
};

// 커뮤 서버: 운영 계정 = 소유자 역할(administrator 권한)을 가진 로그인 계정.
// 서버의 CommunityOperator.operator? 와 같은 기준이다. 화면 표시용일 뿐이고
// 실제 권한 검사는 서버에서 한다.
export const isCommunityOperator = (permissions: number) =>
  (permissions & PERMISSION_ADMINISTRATOR) === PERMISSION_ADMINISTRATOR;

// 커뮤 서버: 모든 글 열람 권한(소유자 포함). 서버의 CommunityOperator.view_all? 와 같은 기준이며
// 화면 표시용이다.
export const canViewAllContent = (permissions: number) =>
  isCommunityOperator(permissions) ||
  (permissions & PERMISSION_VIEW_ALL_CONTENT) === PERMISSION_VIEW_ALL_CONTENT;

// 커뮤 서버: 그룹 관리 권한(소유자 포함). 서버의 CommunityOperator.manage_groups? 와 같은 기준이며
// 화면 표시용이다. 구성원 목록은 이 권한이 아니라 isCommunityOperator로 판단한다.
export const canManageCommunityGroups = (permissions: number) =>
  isCommunityOperator(permissions) ||
  (permissions & PERMISSION_MANAGE_COMMUNITY_GROUPS) ===
    PERMISSION_MANAGE_COMMUNITY_GROUPS;

// 커뮤 서버: 그룹 채팅방 만들기 권한(소유자 포함). 서버의 CommunityOperator.create_group_chats? 와 같은
// 기준이며 화면 표시용이다(실제 검사는 서버에서 한다).
export const canCreateGroupChats = (permissions: number) =>
  isCommunityOperator(permissions) ||
  (permissions & PERMISSION_CREATE_GROUP_CHATS) ===
    PERMISSION_CREATE_GROUP_CHATS;
