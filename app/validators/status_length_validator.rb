# frozen_string_literal: true

class StatusLengthValidator < ActiveModel::Validator
  MAX_CHARS = 1000
  URL_PLACEHOLDER_CHARS = 23
  URL_PLACEHOLDER = 'x' * 23
  LEADING_MENTIONS_RE = /\A(?:\s*@[[:word:]]+(?:@[[:word:].-]+)?)+\s*/

  def validate(status)
    return unless status.local? && !status.reblog?

    status.errors.add(:text, I18n.t('statuses.over_character_limit', max: MAX_CHARS)) if too_long?(status)
  end

  private

  def too_long?(status)
    length = countable_length(combined_text(status))

    # 넘을 때만 답글 받는 사람 아이디를 빼 본다(평소에는 DB를 더 조회하지 않게).
    length > MAX_CHARS && length - reply_mentions_length(status) > MAX_CHARS
  end

  def countable_length(str)
    str.each_grapheme_cluster.size
  end

  def combined_text(status)
    text = status.text
    # 커뮤 서버: 채팅 메시지(DM) 앞에 서버가 붙이는 받는 사람 @아이디는 글자 수에 넣지 않는다.
    text = text.to_s.sub(LEADING_MENTIONS_RE, '') if status.direct_visibility?

    [status.spoiler_text, countable_text(text)].join
  end

  def countable_text(str)
    return '' if str.blank?

    # To ensure that we only give length concessions to entities that
    # will be correctly parsed during formatting, we go through full
    # entity extraction

    entities = Extractor.remove_overlapping_entities(Extractor.extract_urls_with_indices(str, extract_url_without_protocol: false) + Extractor.extract_mentions_or_lists_with_indices(str))

    rewrite_entities(str, entities) do |entity|
      if entity[:url]
        URL_PLACEHOLDER
      elsif entity[:screen_name]
        "@#{entity[:screen_name].split('@').first}"
      end
    end
  end

  def rewrite_entities(str, entities)
    entities.sort_by! { |entity| entity[:indices].first }
    result = +''

    last_index = entities.reduce(0) do |index, entity|
      result << str[index...entity[:indices].first]
      result << yield(entity)
      entity[:indices].last
    end

    result << str[last_index..]
    result
  end

  # 커뮤 서버: 답글 맨 앞의 받는 사람 @아이디(답글 상자가 미리 넣어 주는 것)는 글자 수에 넣지 않는다.
  # 원글 쓴 사람과 원글에서 멘션된 이 서버 사람만, 한 사람당 한 번만 뺀다(아무 아이디나 늘어놓아 1000자를 넘기지 못하게).
  # 그룹 글은 원글 쓴 사람만 뺀다. 구성원 멘션까지 빼 주면 글자 수로 누가 구성원인지 알아낼 수 있다.
  # 채팅 메시지(DM)는 따로 처리하므로 여기서는 빼지 않는다.
  REPLY_MENTION_RE = /\G@([a-z0-9_]+)(?:[ \t\r\n\f\v]+|\z)/i
  private_constant :REPLY_MENTION_RE

  def reply_mentions_length(status)
    return 0 if !status.reply? || status.direct_visibility? || status.thread.nil?

    recipients = reply_recipient_usernames(status)
    return 0 if recipients.empty?

    text = status.text.to_s
    position = 0
    seen = Set.new

    while (match = REPLY_MENTION_RE.match(text, position))
      username = match[1].downcase
      break unless recipients.include?(username) && seen.add?(username)

      position = match.end(0)
    end

    countable_length(text[0...position])
  end

  def reply_recipient_usernames(status)
    parent = status.thread
    account_ids = [parent.account_id]
    account_ids.concat(parent.active_mentions.pluck(:account_id)) if parent.community_group_id.nil?

    Account.local.where(id: account_ids).where.not(id: status.account_id).pluck(:username).to_set(&:downcase)
  end
end
