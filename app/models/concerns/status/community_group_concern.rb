# frozen_string_literal: true

# 커뮤 서버: 그룹 전용 글
module Status::CommunityGroupConcern
  extend ActiveSupport::Concern

  included do
    validates :visibility, inclusion: { in: %w(limited) }, if: :community_group_id?

    # 예전에 북마크·마음을 눌렀다가 그룹에서 빠진 글을 목록에서 뺀다.
    scope :without_hidden_group_posts, lambda { |account|
      next all if CommunityOperator.view_all?(account)

      ungrouped = where(community_group_id: nil)
      next ungrouped if account.nil?

      ungrouped
        .or(where(account_id: account.id))
        .or(where(community_group_id: CommunityGroupMembership.where(account_id: account.id).select(:community_group_id)))
    }

    # 홈 피드를 새로 만들 때 넣을 글: 공식 기준에 내가 속한 그룹의 글을 더한다.
    scope :home_eligible_for, lambda { |account|
      list_eligible_visibility.or(where(community_group_id: CommunityGroupMembership.where(account_id: account.id).select(:community_group_id)))
    }
  end

  def hidden_group_post?(account)
    community_group_id? && !StatusPolicy.new(account, self).show?
  end
end
