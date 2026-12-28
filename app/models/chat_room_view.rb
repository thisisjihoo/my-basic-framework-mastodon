# frozen_string_literal: true

# == Schema Information
#
# Table name: chat_room_views
#
#  id                  :bigint(8)        not null, primary key
#  created_at          :datetime         not null
#  updated_at          :datetime         not null
#  account_id          :bigint(8)        not null
#  chat_room_id        :bigint(8)        not null
#  last_seen_status_id :bigint(8)
#

# 커뮤 서버: 운영 계정·열람 권한자가 참여하지 않은 방을 어디까지 봤는지. 채팅 배지에만 쓴다.
# 참여자의 읽음과 따로 두어서, 열람해도 참여자의 안 읽은 수는 줄지 않는다.
class ChatRoomView < ApplicationRecord
  belongs_to :chat_room
  belongs_to :account

  validates :account_id, uniqueness: { scope: :chat_room_id }
end
