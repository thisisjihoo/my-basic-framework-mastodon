# frozen_string_literal: true

# 서버가 그리는 화면(환경설정)에서 쓰는 이 서버 전용 도우미.
# 아이콘 모양은 app/javascript/mastodon/features/community/rail.tsx와 같다.
module CommunitySettingsHelper
  RAIL_ICONS = {
    home: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>',
    notifications: '<path d="M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4"/>',
    pending_mentions: '<path d="M3 5h12v9H8l-5 4zM18 9h3v11l-4-3h-6"/>',
    chats: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
    groups: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c1-5 12-5 14 0M17 5a3.5 3.5 0 010 7M18 14c3 .5 4 3 4 6"/>',
    follow_requests: '<circle cx="10" cy="8" r="4"/><path d="M2 21c1-6 15-6 16 0M19 8v6M16 11h6"/>',
    scheduled: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M12 13v3l2 1"/>',
    bookmarks: '<path d="M6 4h12v17l-6-4-6 4z"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-6 15-6 16 0z"/>',
    preferences: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    compose: '<path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5M9 15l1-4 8-8 3 3-8 8z"/>',
  }.freeze

  def community_rail_icon(name)
    # 위의 고정된 문자열만 넣으므로 안전하다.
    tag.svg(RAIL_ICONS.fetch(name).html_safe, class: 'community-rail__icon', viewBox: '0 0 24 24', 'aria-hidden': true) # rubocop:disable Rails/OutputSafety
  end

  def community_rail_link(name, path, active: false, badge: nil)
    label = t("community_settings.rail.#{name}")
    full_label = badge ? "#{label} (#{badge})" : label

    link_to path, class: ['community-rail__item', { 'community-rail__item--active': active }], title: label, 'aria-label': full_label do
      safe_join([community_rail_icon(name), badge && tag.span(badge, class: 'community-rail__badge', 'aria-hidden': true)].compact)
    end
  end

  # 입력하는 동안 숫자는 entrypoints/public.tsx가 바꾼다.
  def character_count(text, input_id, limit)
    tag.span(class: 'settings-count') do
      safe_join([tag.span(text.to_s.each_grapheme_cluster.size, data: { counter_for: input_id }), " / #{limit}"])
    end
  end

  def community_follow_requests_count
    FollowRequest.where(target_account: current_account).count
  end

  def notification_policy_options
    NotificationPolicy.for_not_followings.keys.map { |value| [t("community_settings.notifications.policies.#{value}"), value] }
  end

  # 단어 이름과 다른 키워드만 덧붙여 보여 준다.
  def extra_filter_keywords(filter)
    filter.keywords.map(&:keyword).uniq - [filter.title]
  end
end
