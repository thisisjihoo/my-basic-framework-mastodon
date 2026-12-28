# frozen_string_literal: true

# == Schema Information
#
# Table name: chat_memberships
#
#  id                  :bigint(8)        not null, primary key
#  left_at             :datetime
#  created_at          :datetime         not null
#  updated_at          :datetime         not null
#  account_id          :bigint(8)        not null
#  chat_room_id        :bigint(8)        not null
#  last_read_status_id :bigint(8)
#

# 커뮤 서버: 채팅방 참여자. 나가도 행은 남기고 left_at을 채운다.
class ChatMembership < ApplicationRecord
  belongs_to :chat_room, inverse_of: :memberships
  belongs_to :account

  validates :account_id, uniqueness: { scope: :chat_room_id }

  scope :active, -> { where(left_at: nil) }

  def active?
    left_at.nil?
  end

  def read_receipts?
    account.user.nil? || account.user.setting_chat_read_receipts != false
  end
end
