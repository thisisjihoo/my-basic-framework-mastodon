# frozen_string_literal: true

# 커뮤 서버: 채팅방. 참여자는 지금 남아 있는 사람만 보낸다.
class REST::ChatRoomSerializer < ActiveModel::Serializer
  attributes :id, :name, :group, :member, :unread, :last_message, :last_message_at, :created_at

  has_many :accounts, serializer: REST::AccountSerializer

  def id
    object.id.to_s
  end

  def accounts
    object.active_memberships.map(&:account)
  end

  # 보는 사람이 이 방의 참여자인가(운영 열람이면 false)
  def member
    viewer_membership.present?
  end

  # 참여자는 내 읽음 기준, 참여하지 않은 운영 계정·열람 권한자는 열람 기록 기준
  def unread
    return false if last_status.nil? || last_status.account_id == current_user.account_id

    seen_id = if viewer_membership
                viewer_membership.last_read_status_id
              elsif CommunityOperator.view_all?(current_user.account)
                object.views.find { |view| view.account_id == current_user.account_id }&.last_seen_status_id
              else
                return false
              end

    (seen_id || 0) < last_status.id
  end

  def last_message
    return if last_status.nil?

    {
      id: last_status.id.to_s,
      account_id: last_status.account_id.to_s,
      text: object.display_text(last_status),
      created_at: last_status.created_at,
    }
  end

  private

  def viewer_membership
    return @viewer_membership if defined?(@viewer_membership)

    @viewer_membership = object.active_memberships.find { |membership| membership.account_id == current_user.account_id }
  end

  def last_status
    return @last_status if defined?(@last_status)

    # 목록은 컨트롤러가 미리 불러 둔 것을 쓴다
    @last_status = if instance_options.key?(:last_statuses)
                     instance_options[:last_statuses][object.conversation_id]
                   else
                     object.messages.where.not(account_id: hidden_account_ids).reorder(id: :desc).first
                   end
  end

  def hidden_account_ids
    instance_options[:hidden_account_ids] || []
  end
end
