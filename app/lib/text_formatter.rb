# frozen_string_literal: true

class TextFormatter
  include ActionView::Helpers::TextHelper
  include ERB::Util
  include RoutingHelper

  URL_PREFIX_REGEX = %r{\A(https?://(www\.)?|xmpp:)}

  DEFAULT_REL = %w(nofollow noopener).freeze

  DEFAULT_OPTIONS = {
    multiline: true,
  }.freeze

  attr_reader :text, :options

  # @param [String] text
  # @param [Hash] options
  # @option options [Boolean] :multiline
  # @option options [Boolean] :with_domains
  # @option options [Boolean] :with_rel_me
  # @option options [Array<Account>] :preloaded_accounts
  # @option options [Boolean] :text_effects 커뮤 서버: **굵게** 같은 텍스트 효과(TextEffects)
  # @option options [String] :community_group_name 커뮤 서버: 본문에서 색을 넣을 그룹 이름
  def initialize(text, options = {})
    @text    = text
    @options = DEFAULT_OPTIONS.merge(options)
  end

  def entities
    @entities ||= with_group_entities(without_effect_markers(Extractor.extract_entities_with_indices(text, extract_url_without_protocol: false)))
  end

  # 커뮤 서버: 링크 주소는 `[`를 글자로 받아서 "[color=#f00]https://a.com/b[/color]"의 `[/color`까지 주소로 먹는다.
  # 텍스트 효과를 쓸 때는 주소에서 색 표시가 시작되는 곳 앞까지만 링크로 본다.
  EFFECT_MARKER_IN_URL_REGEX = %r{\[/?(?:color|bg)\b}
  EFFECT_MARKER_AND_REST_REGEX = %r{\[/?(?:color|bg)\b.*\z}

  def without_effect_markers(entities)
    return entities unless text_effects?

    entities.filter_map do |entity|
      cut = entity[:url]&.index(EFFECT_MARKER_IN_URL_REGEX)
      next entity if cut.nil?
      next if cut.zero?

      entity.merge(url: entity[:url][0...cut], indices: [entity[:indices].first, entity[:indices].first + cut])
    end
  end

  def to_s
    return add_quote_fallback('').html_safe if text.blank? # rubocop:disable Rails/OutputSafety

    html = text_effects? ? rewrite_with_text_effects : rewrite { |entity| link_to_entity(entity) }

    if multiline?
      html = if text_effects? && TextEffects.quote_lines?(html)
               TextEffects.paragraphs(html.delete("\r"))
             else
               simple_format(html, {}, sanitize: false).delete("\n")
             end
    end
    html = add_quote_fallback(html) if options[:quoted_status].present?

    html.html_safe # rubocop:disable Rails/OutputSafety
  end

  class << self
    include ERB::Util
    include ActionView::Helpers::TagHelper

    def shortened_link(url, rel_me: false)
      url = Addressable::URI.parse(url).to_s
      rel = rel_me ? (DEFAULT_REL + %w(me)) : DEFAULT_REL

      prefix      = url.match(URL_PREFIX_REGEX).to_s
      display_url = url[prefix.length, 30]
      suffix      = url[(prefix.length + 30)..]
      cutoff      = url[prefix.length..].length > 30

      if suffix && suffix.length == 1 # revert truncation to account for ellipsis
        display_url += suffix
        suffix = nil
        cutoff = false
      end

      tag.a href: url, target: '_blank', rel: rel.join(' '), translate: 'no' do
        tag.span(prefix, class: 'invisible') +
          tag.span(display_url, class: (cutoff ? 'ellipsis' : '')) +
          tag.span(suffix, class: 'invisible')
      end
    rescue Addressable::URI::InvalidURIError, IDN::Idna::IdnaError
      h(url)
    end

    def link_to_mention(account, with_domain: false)
      url = ActivityPub::TagManager.instance.url_for(account)
      display_username = with_domain ? account.pretty_acct : account.username

      <<~HTML.squish
        <span class="h-card" translate="no"><a href="#{h(url)}" class="u-url mention">@<span>#{h(display_username)}</span></a></span>
      HTML
    end
  end

  private

  # 커뮤 서버: @그룹이름도 멘션처럼 다룬다. 영문 이름은 계정 멘션으로도 잡히므로 그 자리를 바꾸고,
  # 링크 주소 안에 있는 것은 건드리지 않는다.
  def with_group_entities(found)
    return found if options[:community_group_name].blank?

    groups = CommunityGroup.tag_entities(text, options[:community_group_name]).reject do |group|
      found.any? { |entity| entity[:url] && overlap?(entity, group) }
    end

    found.reject { |entity| groups.any? { |group| overlap?(entity, group) } } + groups
  end

  def overlap?(one, other)
    one[:indices].first < other[:indices].last && other[:indices].first < one[:indices].last
  end

  def rewrite
    entities.sort_by! do |entity|
      entity[:indices].first
    end

    result = +''

    last_index = entities.reduce(0) do |index, entity|
      indices = entity[:indices]
      result << h(text[index...indices.first])
      result << yield(entity)
      indices.last
    end

    result << h(text[last_index..])

    result
  end

  def link_to_entity(entity)
    if entity[:url]
      link_to_url(entity)
    elsif entity[:hashtag]
      link_to_hashtag(entity)
    elsif entity[:screen_name]
      link_to_mention(entity)
    elsif entity[:group]
      %(<span class="community-group-mention" translate="no">@#{h(entity[:group])}</span>)
    end
  end

  # 커뮤 서버: 링크·멘션·해시태그를 자리표시로 바꿔 둔 채 텍스트 효과를 적용한다.
  def rewrite_with_text_effects
    placeholders = []

    escaped = rewrite do |entity|
      placeholders << link_to_entity(entity)
      TextEffects.placeholder(placeholders.size - 1)
    end

    TextEffects.apply_inline(escaped, placeholders)
  end

  def link_to_url(entity)
    TextFormatter.shortened_link(entity[:url], rel_me: with_rel_me?)
  end

  # 커뮤 서버: 해시태그 기능을 쓰지 않아서 `#단어`를 링크로 만들지 않고 글자 그대로 둔다(#71).
  # 쓴 글자(전각 `＃` 포함)를 그대로 보여 준다.
  def link_to_hashtag(entity)
    h(text[entity[:indices].first...entity[:indices].last])
  end

  def link_to_mention(entity)
    username, domain = entity[:screen_name].split('@')
    domain           = nil if local_domain?(domain)
    account          = nil

    if preloaded_accounts?
      same_username_hits = 0

      preloaded_accounts.each do |other_account|
        same_username = other_account.username.casecmp(username).zero?
        same_domain   = other_account.domain.nil? ? domain.nil? : other_account.domain.casecmp(domain)&.zero?

        if same_username && !same_domain
          same_username_hits += 1
        elsif same_username && same_domain
          account = other_account
        end
      end
    else
      account = entity_cache.mention(username, domain)
    end

    return "@#{h(entity[:screen_name])}" if account.nil?

    TextFormatter.link_to_mention(account, with_domain: same_username_hits&.positive? || with_domains?)
  end

  def entity_cache
    @entity_cache ||= EntityCache.instance
  end

  def tag_manager
    @tag_manager ||= TagManager.instance
  end

  delegate :local_domain?, to: :tag_manager

  def multiline?
    options[:multiline]
  end

  def with_domains?
    options[:with_domains]
  end

  def text_effects?
    options[:text_effects]
  end

  def with_rel_me?
    options[:with_rel_me]
  end

  def preloaded_accounts
    options[:preloaded_accounts]
  end

  def preloaded_accounts?
    preloaded_accounts.present?
  end

  def add_quote_fallback(html)
    return html if options[:quoted_status].nil?

    url = ActivityPub::TagManager.instance.url_for(options[:quoted_status]) || ActivityPub::TagManager.instance.uri_for(options[:quoted_status])
    return html if url.blank? || html.include?(url)

    <<~HTML.squish
      <p class="quote-inline">RE: #{TextFormatter.shortened_link(url)}</p>#{html}
    HTML
  end
end
