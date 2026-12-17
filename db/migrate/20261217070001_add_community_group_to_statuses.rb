# frozen_string_literal: true

# 커뮤 서버: 그룹 전용 글이 어느 그룹의 글인지 기억한다.
class AddCommunityGroupToStatuses < ActiveRecord::Migration[8.1]
  disable_ddl_transaction!

  def change
    add_column :statuses, :community_group_id, :bigint
    add_index :statuses, :community_group_id, algorithm: :concurrently, where: 'community_group_id IS NOT NULL'
    add_foreign_key :statuses, :community_groups, column: :community_group_id, on_delete: :restrict, validate: false
  end
end
