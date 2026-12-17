# frozen_string_literal: true

Fabricator(:community_group) do
  name { sequence(:community_group_name) { |i| "그룹#{i + 10}" } }
end
