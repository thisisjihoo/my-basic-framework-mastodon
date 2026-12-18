# frozen_string_literal: true

# 커뮤 서버: 팔로워 전용 글의 부스트(2026-12-18 결정).
# 모든 글이 팔로워 전용이라 다른 사람도 부스트할 수 있게 했다(공식은 글쓴이만 가능).
# 부스트는 부스트한 사람의 팔로워에게 가지만, 원래 글을 볼 수 없는 사람에게는 보이지 않아야 한다.
# 원래 글을 볼 수 있는가는 StatusPolicy와 같은 기준(글쓴이 본인, 글쓴이를 팔로우, 원래 글에 멘션됨)이다.
module Status::CommunityReblogConcern
  extend ActiveSupport::Concern

  included do
    # 목록(프로필 등)에서 원래 글을 볼 수 없는 팔로워 전용 글의 부스트를 뺀다.
    scope :without_hidden_private_reblogs, lambda { |account|
      next all if CommunityOperator.operator?(account)

      hidden_originals = Status.where(visibility: :private)
      if CommunityOperator.view_all?(account)
        # 권한을 받은 사람은 모든 글을 보지만, 원래 글쓴이에게 차단당했으면 못 본다(StatusPolicy와 같음).
        hidden_originals = hidden_originals.where(account_id: Block.where(target_account_id: account.id).select(:account_id))
      elsif !account.nil?
        hidden_originals = hidden_originals
          .where.not(account_id: account.id)
          .where.not(account_id: Follow.where(account_id: account.id).select(:target_account_id))
          .where.not(id: Mention.where(account_id: account.id).select(:status_id))
      end

      where(reblog_of_id: nil).or(where.not(reblog_of_id: hidden_originals.select(:id)))
    }
  end

  # 이 부스트의 원래 글을 account가 볼 수 없는가
  def hidden_private_reblog?(account)
    reblog? && reblog.present? && reblog.private_visibility? && !StatusPolicy.new(account, reblog).show?
  end
end
