# frozen_string_literal: true

class InvitePolicy < ApplicationPolicy
  def index?
    role.can?(:manage_invites)
  end

  # 커뮤 서버: 초대 링크는 운영 계정만 만든다(역할 설정과 상관없이 서버에서 막는다).
  def create?
    role.can?(:invite_users) && CommunityOperator.operator?(current_account)
  end

  def deactivate_all?
    role.can?(:manage_invites)
  end

  def destroy?
    owner? || role.can?(:manage_invites)
  end

  private

  def owner?
    record.user_id == current_user&.id
  end
end
