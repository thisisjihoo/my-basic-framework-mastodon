# frozen_string_literal: true

class REST::ScheduledStatusSerializer < ActiveModel::Serializer
  include FormattingHelper

  attributes :id, :scheduled_at, :params, :content

  has_many :media_attachments, serializer: REST::MediaAttachmentSerializer

  def id
    object.id.to_s
  end

  # 웹의 예약 게시물 화면에서 텍스트 효과까지 게시될 모양대로 보여 준다.
  def content
    html_aware_format(object.params['text'].to_s, true, community_group_name: community_group_name, text_effects: true)
  end

  def params
    object.params.merge(
      quoted_status_id: object.params['quoted_status_id']&.to_s,
      community_group_id: object.params['community_group_id']&.to_s,
      community_group_name: community_group_name,
      quote_approval_policy: InteractionPolicy::POLICY_FLAGS.keys.find { |key| object.params['quote_approval_policy']&.anybits?(InteractionPolicy::POLICY_FLAGS[key] << 16) }&.to_s || 'nobody'
    )
  end

  private

  def community_group_name
    return if object.params['community_group_id'].blank?

    @community_group_name ||= CommunityGroup.find_by(id: object.params['community_group_id'])&.name
  end
end
