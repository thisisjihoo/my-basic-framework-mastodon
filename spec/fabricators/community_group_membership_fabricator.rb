# frozen_string_literal: true

Fabricator(:community_group_membership) do
  community_group { Fabricate.build(:community_group) }
  account { Fabricate.build(:account) }
end
