# frozen_string_literal: true

# 커뮤 서버: 운영 권한 판단.
# - 운영 계정(operator?) = 소유자 역할(administrator 권한)을 가진 로컬 계정.
#   초대 링크 만들기, 초대 가입 자동 확인, 수정 기록 보기는 운영 계정만 한다.
# - 모든 글 열람(view_all?) = 역할에 view_all_content 권한이 있는 로컬 계정.
#   소유자는 administrator라서 항상 가진다. 소유자가 다른 역할에 나눠 줄 수 있다.
#   이 권한이 있으면 팔로우하지 않아도 모든 공개 범위의 글(DM 포함)을 본다.
# - 그룹 관리(manage_groups?) = 역할에 manage_community_groups 권한이 있는 로컬 계정.
#   구성원 목록과 인원수는 이 권한으로도 볼 수 없고 운영 계정만 본다.
# - 그룹 채팅 만들기(create_group_chats?) = 역할에 create_group_chats 권한이 있는 로컬 계정(2026-12-18 결정).
#   1:1 채팅은 누구나 만든다. 이미 있는 그룹 채팅방에서 말하는 데는 권한이 필요 없다.
module CommunityOperator
  module_function

  def operator?(account)
    return false unless local_user?(account)

    account.user.role&.administrator? || false
  end

  def view_all?(account)
    return false unless local_user?(account)

    account.user.role&.can?(:view_all_content) || false
  end

  def manage_groups?(account)
    return false unless local_user?(account)

    account.user.role&.can?(:manage_community_groups) || false
  end

  def create_group_chats?(account)
    return false unless local_user?(account)

    account.user.role&.can?(:create_group_chats) || false
  end

  # 모든 글 열람 권한이 있는 계정들의 ID(실시간 전달·삭제 알림 대상).
  # 역할로 후보를 좁힌 뒤 view_all?과 같은 기준(사용 가능한 계정인지 포함)으로 다시 거른다.
  def view_all_account_ids
    mask     = UserRole::FLAGS[:administrator] | UserRole::FLAGS[:view_all_content]
    role_ids = UserRole.where('permissions & :mask <> 0', mask: mask).select(:id)

    Account.local.joins(:user).where(users: { role_id: role_ids }).includes(user: :role).select { |account| view_all?(account) }.map(&:id)
  end

  # 열람 권한이 없었다면 못 봤을 글의 ID만 고른다("열람 권한으로 보는 글" 표시).
  # 내 글, 공개 글(글쓴이가 나를 차단한 경우는 제외), 팔로우한 사람의 글, 나를 멘션한 글, 내가 속한 그룹의 글은 들어가지 않는다.
  # 기준은 StatusPolicy#show?의 일반 규칙과 같아야 한다(spec에서 서로 비교한다).
  # 글 수와 상관없이 쿼리 수가 일정하다.
  # @return [Set<Integer>]
  def permission_only_status_ids(account, statuses)
    return Set.new unless view_all?(account)

    statuses = statuses.compact.uniq.reject { |status| status.account_id == account.id }
    return Set.new if statuses.empty?

    author_ids  = statuses.map(&:account_id).uniq
    following   = account.active_relationships.where(target_account_id: author_ids).pluck(:target_account_id).to_set
    blocked_by  = account.blocked_by_relationships.where(account_id: author_ids).pluck(:account_id).to_set
    mentioned   = Mention.where(account_id: account.id, status_id: statuses.map(&:id)).pluck(:status_id).to_set
    group_ids   = CommunityGroupMembership.where(account_id: account.id, community_group_id: statuses.filter_map(&:community_group_id)).pluck(:community_group_id).to_set

    statuses.reject do |status|
      if status.community_group_id?
        group_ids.include?(status.community_group_id) && blocked_by.exclude?(status.account_id)
      elsif status.direct_visibility? || status.limited_visibility?
        mentioned.include?(status.id)
      elsif status.private_visibility?
        following.include?(status.account_id) || mentioned.include?(status.id)
      else
        blocked_by.exclude?(status.account_id)
      end
    end.to_set(&:id)
  end

  # 로그인해서 쓸 수 있는 로컬 계정만(사용 중지·정지·미승인·미확인 계정은 권한 없음)
  def local_user?(account)
    !account.nil? && account.local? && !account.user.nil? && account.user.functional?
  end
end
