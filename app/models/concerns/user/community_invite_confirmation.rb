# frozen_string_literal: true

# 커뮤 서버: 메일 서버를 쓰지 않으므로, 운영 계정이 만든 유효한 초대 링크로
# 가입한 사람은 이메일 확인 없이 바로 확인 처리한다. 확인 메일도 보내지 않는다.
# 그 밖의 가입(초대 없음, 운영 계정이 아닌 사람의 초대)은 공식 동작 그대로다.
module User::CommunityInviteConfirmation
  extend ActiveSupport::Concern

  included do
    # 승인 여부(set_approved)는 커밋 뒤 후속 처리에서 보므로 콜백 순서와 상관없다.
    before_create :confirm_community_invitee
    after_create_commit :finish_community_invitee_confirmation, if: :confirmed_by_community_invite?
  end

  def community_invite_signup?
    valid_invitation? && CommunityOperator.operator?(invite.user&.account)
  end

  private

  def confirmed_by_community_invite?
    @confirmed_by_community_invite == true
  end

  def confirm_community_invitee
    return if confirmed? || !community_invite_signup?

    # Devise 확인 메일은 확인되지 않은 사용자에게만 나가므로 여기서 막힌다.
    skip_confirmation!
    @confirmed_by_community_invite = true
  end

  def finish_community_invitee_confirmation
    # 공식 이메일 확인 직후와 같은 후속 처리(타임라인 준비 또는 승인 대기 알림).
    after_confirmation_tasks
  end
end
