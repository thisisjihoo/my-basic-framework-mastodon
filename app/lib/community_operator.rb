# frozen_string_literal: true

# 커뮤 서버: 운영 계정 판단.
# 운영 계정 = 소유자 역할(관리자 권한 전체, administrator 권한)을 가진 로컬 계정.
# 운영 계정은 팔로우하지 않아도 모든 공개 범위의 글을 볼 수 있다.
module CommunityOperator
  module_function

  def operator?(account)
    return false if account.nil? || !account.local?

    account.user&.role&.administrator? || false
  end

  # 운영 계정들의 계정 ID
  def account_ids
    role_ids = UserRole.where('permissions & :flag = :flag', flag: UserRole::FLAGS[:administrator]).select(:id)

    Account.local.joins(:user).where(users: { role_id: role_ids }).pluck(:id)
  end
end
