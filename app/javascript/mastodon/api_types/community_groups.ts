// 서버의 REST::CommunityGroupSerializer
export interface ApiCommunityGroupJSON {
  id: string;
  name: string;
  // 운영 계정에게만 온다
  members_count?: number;
}

// 그룹 전용 글에 붙는 정보(CommunityGroup.status_payload)
export interface ApiStatusCommunityGroupJSON {
  id: string;
  name: string;
  deleted: boolean;
  // 운영 계정에게만 온다
  recipients_count?: number;
}
