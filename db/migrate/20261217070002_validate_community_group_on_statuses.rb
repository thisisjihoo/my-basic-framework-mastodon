# frozen_string_literal: true

class ValidateCommunityGroupOnStatuses < ActiveRecord::Migration[8.1]
  def change
    validate_foreign_key :statuses, :community_groups
  end
end
