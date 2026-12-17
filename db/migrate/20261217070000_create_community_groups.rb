# frozen_string_literal: true

# 커뮤 서버: 그룹 멘션
class CreateCommunityGroups < ActiveRecord::Migration[8.1]
  def change
    create_table :community_groups do |t|
      t.string :name, null: false
      # 지운 그룹도 행은 남긴다. 그 그룹의 글이 계속 그룹 글로 남아 있어야 운영 계정과 글쓴이만 볼 수 있다.
      t.datetime :deleted_at
      t.timestamps
    end

    add_index :community_groups, 'lower(name)', unique: true, where: 'deleted_at IS NULL', name: 'index_community_groups_on_lower_name'

    create_table :community_group_memberships do |t|
      t.belongs_to :community_group, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.belongs_to :account, null: false, foreign_key: { on_delete: :cascade }
      t.timestamps
    end

    add_index :community_group_memberships, [:community_group_id, :account_id], unique: true, name: 'index_community_group_memberships_on_group_and_account'
  end
end
