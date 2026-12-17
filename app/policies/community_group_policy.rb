# frozen_string_literal: true

# 커뮤 서버: 그룹 관리 권한자는 만들기·이름 바꾸기·추가·빼기·삭제를 하고,
# 구성원 목록은 운영 계정만 본다.
class CommunityGroupPolicy < ApplicationPolicy
  def manage?
    CommunityOperator.manage_groups?(current_account)
  end

  def view_members?
    CommunityOperator.operator?(current_account)
  end
end
