# frozen_string_literal: true

# 커뮤 서버: 운영 권한 판단.
# - 운영 계정(operator?) = 소유자 역할(administrator 권한)을 가진 로컬 계정.
#   초대 링크 만들기, 초대 가입 자동 확인, 수정 기록 보기는 운영 계정만 한다.
# - 모든 글 열람(view_all?) = 역할에 view_all_content 권한이 있는 로컬 계정.
#   소유자는 administrator라서 항상 가진다. 소유자가 다른 역할에 나눠 줄 수 있다.
#   이 권한이 있으면 팔로우하지 않아도 모든 공개 범위의 글(DM 포함)을 본다.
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

  # 모든 글 열람 권한이 있는 계정들의 ID(실시간 전달·삭제 알림 대상)
  def view_all_account_ids
    mask     = UserRole::FLAGS[:administrator] | UserRole::FLAGS[:view_all_content]
    role_ids = UserRole.where('permissions & :mask <> 0', mask: mask).select(:id)

    Account.local.joins(:user).where(users: { role_id: role_ids }).pluck(:id)
  end

  def local_user?(account)
    !account.nil? && account.local? && !account.user.nil?
  end
end
