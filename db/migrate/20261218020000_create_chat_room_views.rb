# frozen_string_literal: true

# 커뮤 서버: 운영 계정·열람 권한자가 참여하지 않은 방을 어디까지 봤는지(채팅 배지용).
# 참여자의 읽음(chat_memberships.last_read_status_id)과 따로 두어 열람이 읽음으로 치이지 않게 한다.
class CreateChatRoomViews < ActiveRecord::Migration[8.1]
  def change
    create_table :chat_room_views do |t|
      t.belongs_to :chat_room, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.belongs_to :account, null: false, foreign_key: { on_delete: :cascade }
      t.bigint :last_seen_status_id
      t.timestamps
    end

    add_index :chat_room_views, [:chat_room_id, :account_id], unique: true
  end
end
