# frozen_string_literal: true

# 커뮤 서버: 단체 채팅방 이름. 정하지 않으면(nil) 화면에서 참여자 이름을 나열한다.
class AddNameToChatRooms < ActiveRecord::Migration[8.1]
  def change
    add_column :chat_rooms, :name, :string
  end
end
