# frozen_string_literal: true

class ProcessMentionsService < BaseService
  include Payloadable

  # Scan status for mentions and fetch remote mentioned users,
  # and create local mention pointers
  # @param [Status] status
  def call(status)
    @status = status

    return unless @status.local?

    @previous_mentions = @status.mentions.includes(:account).to_a
    @current_mentions  = []

    Status.transaction do
      scan_text!
      assign_mentions!
    end
  end

  private

  def scan_text!
    @status.text = @status.text.gsub(Account::MENTION_RE) do |match|
      username, domain = Regexp.last_match(1).split('@')

      domain = if TagManager.instance.local_domain?(domain)
                 nil
               else
                 TagManager.instance.normalize_domain(domain)
               end

      mentioned_account = Account.find_remote(username, domain)

      # Unapproved and unconfirmed accounts should not be mentionable
      next match if mentioned_account&.local? && !(mentioned_account.user_confirmed? && mentioned_account.user_approved?)

      # If the account cannot be found or isn't the right protocol,
      # first try to resolve it
      if mention_undeliverable?(mentioned_account)
        begin
          mentioned_account = ResolveAccountService.new.call(Regexp.last_match(1))
        rescue Webfinger::Error, *Mastodon::HTTP_CONNECTION_ERRORS, Mastodon::UnexpectedResponseError
          mentioned_account = nil
        end
      end

      # If after resolving it still isn't found or isn't the right
      # protocol, then give up
      next match if mention_undeliverable?(mentioned_account) || mentioned_account&.unavailable?

      mention   = @previous_mentions.find { |x| x.account_id == mentioned_account.id }
      mention ||= @current_mentions.find  { |x| x.account_id == mentioned_account.id }
      mention ||= @status.mentions.new(account: mentioned_account)

      mention.silent = false

      @current_mentions << mention

      "@#{mentioned_account.acct}"
    end

    @status.save! if @status.persisted?
  end

  def assign_mentions!
    if @status.persisted?
      drop_mentions_outside_community_group!
      drop_mentions_outside_chat_room!
    end

    # Make sure we never mention blocked accounts
    unless @current_mentions.empty?
      mentioned_domains = @current_mentions.filter_map { |m| m.account.domain }.uniq
      blocked_domains   = Set.new(mentioned_domains.empty? ? [] : AccountDomainBlock.where(account_id: @status.account_id, domain: mentioned_domains).pluck(:domain))
      mentioned_account_ids = @current_mentions.map(&:account_id)
      blocked_account_ids = Set.new(@status.account.block_relationships.where(target_account_id: mentioned_account_ids).pluck(:target_account_id))

      dropped_mentions, @current_mentions = @current_mentions.partition { |mention| blocked_account_ids.include?(mention.account_id) || blocked_domains.include?(mention.account.domain) }
      # 커뮤 서버: 그룹 글의 멘션은 구성원 기록이라 차단해도 지우지 않는다(CommunityGroup).
      dropped_mentions.each(&:destroy) unless @status.community_group_id?
    end

    return unless @status.persisted?

    @current_mentions.each do |mention|
      mention.save if mention.new_record? || mention.silent_changed?
    end

    # 커뮤 서버: 그룹 글은 본문에 이름이 없는 구성원도 기록이 있으므로 그대로 둔다.
    return if @status.community_group_id?

    # If previous mentions are no longer contained in the text, convert them
    # to silent mentions, since withdrawing access from someone who already
    # received a notification might be more confusing
    removed_mentions = @previous_mentions - @current_mentions

    Mention.where(id: removed_mentions.map(&:id), silent: false).update_all(silent: true) unless removed_mentions.empty?
  end

  # 커뮤 서버: 그룹 글을 고치면서 구성원이 아닌 사람을 @로 불러도 볼 수 있게 되지 않는다.
  def drop_mentions_outside_community_group!
    return unless @status.community_group_id?

    # scan_text!에서 글을 저장할 때 새 멘션도 저장되므로 기록까지 지운다.
    @current_mentions, outside = @current_mentions.partition { |mention| @status.community_group.reachable?(mention.account) }
    outside.each(&:destroy)
  end

  # 커뮤 서버: 채팅 메시지를 고치면서 방에 없는 사람을 @로 불러도 볼 수 있게 되지 않는다.
  def drop_mentions_outside_chat_room!
    room = ChatRoom.for_status(@status)
    return if room.nil?

    member_ids = room.active_memberships.pluck(:account_id).to_set
    @current_mentions, outside = @current_mentions.partition { |mention| member_ids.include?(mention.account_id) }
    outside.each(&:destroy)
  end

  def mention_undeliverable?(mentioned_account)
    mentioned_account.nil? || (!mentioned_account.local? && !mentioned_account.activitypub?)
  end
end
