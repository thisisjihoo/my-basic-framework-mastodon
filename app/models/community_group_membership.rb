# frozen_string_literal: true

# == Schema Information
#
# Table name: community_group_memberships
#
#  id                 :bigint(8)        not null, primary key
#  created_at         :datetime         not null
#  updated_at         :datetime         not null
#  account_id         :bigint(8)        not null
#  community_group_id :bigint(8)        not null
#

# 커뮤 서버: 그룹 구성원. 누가 구성원인지는 운영 계정에게만 보여 준다.
class CommunityGroupMembership < ApplicationRecord
  belongs_to :community_group, inverse_of: :memberships
  belongs_to :account, inverse_of: :community_group_memberships

  validates :account_id, uniqueness: { scope: :community_group_id }
end
