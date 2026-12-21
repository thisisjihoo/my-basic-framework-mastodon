# frozen_string_literal: true

# 커뮤 서버: 채팅(공식 DM 위에 만든 방)
class CreateChatRooms < ActiveRecord::Migration[8.1]
  def change
    create_table :chat_rooms do |t|
      # 방의 메시지는 모두 이 대화(스레드)에 들어간다. 운영 계정이 말해도 방이 갈라지지 않는다.
      t.belongs_to :conversation, null: false, foreign_key: { on_delete: :cascade }, index: { unique: true }
      # 방을 만든 사람. 메시지가 없는 방은 만든 사람에게만 보인다.
      t.belongs_to :account, null: true, foreign_key: { on_delete: :nullify }, index: false
      t.boolean :group, null: false, default: false
      t.datetime :last_message_at
      t.timestamps
    end

    create_table :chat_memberships do |t|
      t.belongs_to :chat_room, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.belongs_to :account, null: false, foreign_key: { on_delete: :cascade }
      # 나간 사람은 행을 남긴다(나간 사람을 향한 멘션을 빼고, 다시 들어오지 못하게 한다).
      t.datetime :left_at
      t.bigint :last_read_status_id
      t.timestamps
    end

    add_index :chat_memberships, [:chat_room_id, :account_id], unique: true
  end
end
