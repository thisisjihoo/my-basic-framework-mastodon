# frozen_string_literal: true

# == Schema Information
#
# Table name: chat_rooms
#
#  id              :bigint(8)        not null, primary key
#  group           :boolean          default(FALSE), not null
#  last_message_at :datetime
#  name            :string
#  created_at      :datetime         not null
#  updated_at      :datetime         not null
#  account_id      :bigint(8)
#  conversation_id :bigint(8)        not null
#

# 커뮤 서버: 채팅방. 메시지는 공식 DM("언급된 사람만" 글)이고, 방은 그 DM들이 들어가는 대화(스레드) 하나다.
# 누가 방을 볼 수 있는지는 멘션이 아니라 지금 방에 남아 있는 참여자인지로 판단한다(StatusPolicy).
# 운영 계정과 열람 권한자는 참여하지 않은 방도 보고 메시지를 보낼 수 있다(CommunityOperator.view_all?).
class ChatRoom < ApplicationRecord
  include Redisable

  belongs_to :conversation
  belongs_to :account, optional: true

  has_many :memberships, class_name: 'ChatMembership', inverse_of: :chat_room, dependent: :destroy
  has_many :active_memberships, -> { where(left_at: nil) }, class_name: 'ChatMembership', inverse_of: :chat_room, dependent: nil
  has_many :views, class_name: 'ChatRoomView', inverse_of: :chat_room, dependent: :destroy

  # 단체 채팅방 이름 최대 글자 수
  NAME_LIMIT = 30

  validates :name, length: { maximum: NAME_LIMIT }, allow_nil: true

  LEADING_MENTION_RE = /\A\s*@([[:word:]]+(?:@[[:word:].-]+)?)\s*/

  class << self
    # 메시지가 들어 있는 방. DM이 아니거나 방이 없으면 nil.
    def for_status(status)
      return if status.nil? || !status.direct_visibility? || status.conversation_id.nil?

      find_by(conversation_id: status.conversation_id)
    end

    # 새 방을 만든다. 첫 메시지가 이 방의 대화에 들어가도록 대화를 먼저 만든다.
    def start!(creator, accounts, group:, name: nil)
      transaction do
        room = create!(conversation: Conversation.create!, account: creator, group: group, name: group ? name : nil)
        ([creator] + accounts).uniq.each { |account| room.memberships.create!(account: account) }
        room
      end
    end

    # 채팅 화면 밖(모바일 앱 등)에서 새로 보낸 DM도 방으로 묶는다. 보낸 사람과 받은 이 서버 사람이 참여자다.
    def adopt!(status)
      transaction do
        room = create!(conversation_id: status.conversation_id, account: status.account, group: status.mentions.size > 1, last_message_at: status.created_at)
        ([status.account] + status.mentions.includes(:account).map(&:account).select(&:local?)).uniq.each { |account| room.memberships.create!(account: account) }
        room
      end
    end

    # 채팅 배지에 셀 방: 다른 사람이 보낸 안 읽은 메시지가 있는 방.
    # - 내가 참여 중인 방은 내 읽음(chat_memberships) 기준
    # - 운영 계정·열람 권한자는 참여하지 않은 방도 센다(2026-12-18 결정). 열람 기록(chat_room_views) 기준이라
    #   참여자의 읽음에는 영향이 없다.
    # @return [Array<Integer>] 방 ID
    def unread_ids_for(account)
      member_ids = ChatMembership.where(account_id: account.id, left_at: nil)
        .joins(:chat_room)
        .where(newer_than(account, 'chat_memberships.last_read_status_id').arel.exists)
        .pluck(:chat_room_id)

      return member_ids unless CommunityOperator.view_all?(account)

      active_ids = ChatMembership.where(account_id: account.id, left_at: nil).select(:chat_room_id)
      viewed_ids = where.not(id: active_ids)
        .joins(my_views_join(account))
        .where(newer_than(account, 'chat_room_views.last_seen_status_id').arel.exists)
        .pluck(:id)

      member_ids + viewed_ids
    end

    private

    # chat_rooms LEFT JOIN chat_room_views(이 계정의 열람 기록만)
    def my_views_join(account)
      views = ChatRoomView.arel_table
      condition = views[:chat_room_id].eq(arel_table[:id]).and(views[:account_id].eq(account.id))

      arel_table.join(views, Arel::Nodes::OuterJoin).on(condition).join_sources
    end

    # 다른 사람이 보낸, 아직 안 읽은 메시지. 차단 관계로 가려진 사람의 메시지는 목록·대화방처럼 세지 않는다.
    def newer_than(account, column)
      Status.unscoped
        .where(visibility: :direct, deleted_at: nil)
        .where.not(account_id: [account.id] + ChatRoomsHelper.hidden_account_ids(account))
        .where('statuses.conversation_id = chat_rooms.conversation_id')
        .where("statuses.id > COALESCE(#{column}, 0)")
    end
  end

  def messages
    Status.where(conversation_id: conversation_id, visibility: :direct)
  end

  def membership_for(account)
    return if account.nil?

    memberships.find_by(account_id: account.id)
  end

  def active_member?(account)
    return false if account.nil?

    active_memberships.exists?(account_id: account.id)
  end

  # 보낼 수 있는 사람: 남아 있는 참여자, 또는 모든 글 열람 권한자(운영 계정 포함)
  def writable_by?(account)
    active_member?(account) || CommunityOperator.view_all?(account)
  end

  def readable_by?(account)
    writable_by?(account)
  end

  # 화면에 보일 글. 앞에 붙은 받는 사람 @아이디(서버가 붙인 것)는 뺀다.
  def display_text(status, accts = nil)
    accts ||= (status.mentions.map(&:account) + memberships.map(&:account)).to_set { |account| account.acct.downcase }
    text = status.text.to_s

    while (match = text.match(LEADING_MENTION_RE)) && accts.include?(match[1].downcase)
      text = match.post_match
    end

    text.strip
  end

  # 메시지마다 아직 안 읽은 참여자 수. 보낸 사람과 나간 사람은 세지 않는다.
  # 읽음 표시를 끈 참여자는 읽어도 읽은 것으로 치지 않는다.
  # @return [Hash{Integer => Integer}]
  def unread_counts(statuses)
    members = active_memberships.includes(account: :user).to_a

    statuses.to_h do |status|
      count = members.count do |membership|
        next false if membership.account_id == status.account_id

        !membership.read_receipts? || (membership.last_read_status_id || 0) < status.id
      end

      [status.id, count]
    end
  end

  # 실시간: 남아 있는 참여자와 열람 권한자에게 "이 방이 바뀌었다"만 알린다. 내용은 화면이 API로 다시 받는다(그때 권한 검사).
  def broadcast!(account_ids = nil)
    account_ids ||= active_memberships.pluck(:account_id) + CommunityOperator.view_all_account_ids
    message = { event: 'chat', payload: { room_id: id.to_s }.to_json }.to_json

    account_ids.uniq.each { |account_id| redis.publish("timeline:#{account_id}", message) }
  end
end
