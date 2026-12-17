# frozen_string_literal: true

# 커뮤 서버: 그룹. 인원수는 운영 계정에게만 보낸다.
class REST::CommunityGroupSerializer < ActiveModel::Serializer
  attributes :id, :name
  attribute :members_count, if: :operator?

  def id
    object.id.to_s
  end

  def members_count
    object.memberships.size
  end

  def operator?
    CommunityOperator.operator?(current_user&.account)
  end
end
