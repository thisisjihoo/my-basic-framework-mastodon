# frozen_string_literal: true

class PostStatusService < BaseService
  include Redisable
  include Lockable
  include LanguagesHelper

  # How much to delay sending an e-mail about a new post, to allow grouping multiple posts
  EMAIL_DISTRIBUTION_DELAY = 5.minutes.freeze

  # If the job is not executed within this timeframe, it will lose its arguments
  EMAIL_DISTRIBUTION_TTL = 1.hour.to_i

  class UnexpectedMentionsError < StandardError
    attr_reader :accounts

    def initialize(message, accounts)
      super(message)
      @accounts = accounts
    end
  end

  class IdempotencyError < StandardError
    attr_reader :status

    def initialize(status)
      super()
      @status = status
    end
  end

  # Post a text status update, fetch and notify remote users mentioned
  # @param [Account] account Account from which to post
  # @param [Hash] options
  # @option [String] :text Message
  # @option [Status] :thread Optional status to reply to
  # @option [Status] :quoted_status Optional status to quote
  # @option [String] :quote_approval_policy Approval policy for quotes, one of `public`, `followers` or `nobody`
  # @option [Boolean] :sensitive
  # @option [String] :visibility
  # @option [String] :spoiler_text
  # @option [String] :language
  # @option [String] :scheduled_at
  # @option [Hash] :poll Optional poll to attach
  # @option [Enumerable] :media_ids Optional array of media IDs to attach
  # @option [Doorkeeper::Application] :application
  # @option [String] :idempotency Optional idempotency key
  # @option [Boolean] :with_rate_limit
  # @option [Integer] :community_group_id 커뮤 서버: 쓰는 사람이 알고 있는 그룹. 실제와 다르면 올리지 않는다
  # @option [Enumerable] :allowed_mentions Optional array of expected mentioned account IDs, raises `UnexpectedMentionsError` if unexpected accounts end up in mentions
  # @return [Status]
  def call(account, options = {})
    @account     = account
    @options     = options
    @text        = @options[:text] || ''
    @in_reply_to = @options[:thread]
    @quoted_status = @options[:quoted_status]

    preprocess_attributes!

    with_idempotency do
      validate_media!

      if scheduled?
        schedule_status!
      else
        process_status!
      end
    end

    unless scheduled?
      postprocess_status!
      bump_potential_friendship!
    end

    @status
  rescue Antispam::SilentlyDrop, IdempotencyError => e
    e.status
  end

  private

  def preprocess_attributes!
    @sensitive    = (@options[:sensitive].nil? ? @account.user&.setting_default_sensitive : @options[:sensitive]) || @options[:spoiler_text].present?
    @text         = @options.delete(:spoiler_text) if @text.blank? && @options[:spoiler_text].present? && @quoted_status.blank?
    @community_group = resolve_community_group
    @visibility   = @options[:visibility] || @account.user&.setting_default_privacy
    @visibility   = :unlisted if @visibility&.to_sym == :public && @account.silenced?
    @visibility   = :private if @quoted_status&.private_visibility? && %i(public unlisted).include?(@visibility&.to_sym)
    @visibility   = :limited if @community_group # 커뮤 서버: 그룹 글은 고른 공개 범위와 상관없이 그룹 전용
    @scheduled_at = @options[:scheduled_at]&.to_datetime
    @scheduled_at = nil if scheduled_in_the_past?
    resolve_chat_room!
  rescue ArgumentError
    raise ActiveRecord::RecordInvalid
  end

  # 커뮤 서버: 이 글이 그룹 전용 글이면 그 그룹. 그룹 글에 단 답글은 항상 같은 그룹의 글이다.
  # 화면이나 예약이 알고 있던 그룹(community_group_id)과 다르면 올리지 않는다.
  # 그사이 그룹 이름이나 권한이 바뀌어서 그룹 글이 다른 사람에게 보이는 일을 막는다.
  def resolve_community_group
    thread_group = @in_reply_to&.proper&.community_group
    # 채팅 메시지(DM)에서는 @그룹을 그룹 태그로 보지 않는다(그룹 글과 섞이지 않게).
    tagged_group = @options[:visibility]&.to_sym == :direct ? nil : CommunityGroup.tagged_by(@account, @text, @options[:spoiler_text])

    raise Mastodon::ValidationError, I18n.t('community_groups.errors.deleted') if thread_group&.discarded?
    raise Mastodon::ValidationError, I18n.t('community_groups.errors.other_group_thread') if thread_group && tagged_group && thread_group != tagged_group

    @notify_community_group = tagged_group.present?
    group = thread_group || tagged_group
    raise Mastodon::ValidationError, I18n.t('community_groups.errors.changed') if @options[:community_group_id].present? && @options[:community_group_id].to_i != group&.id

    group
  end

  # 커뮤 서버: DM은 채팅 메시지다. 글자만 보낼 수 있고, 방을 나간 사람은 그 방에 쓸 수 없다.
  def resolve_chat_room!
    return unless @visibility&.to_sym == :direct

    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.text_only') if @options[:media_ids].present? || @options[:poll].present? || @quoted_status.present?

    @chat_room = @options[:chat_room] || ChatRoom.for_status(@in_reply_to)
    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.not_member') if @chat_room && !@chat_room.writable_by?(@account)
  end

  def process_status!
    @status = @account.statuses.new(status_attributes)
    process_mentions_service.call(@status)
    safeguard_mentions!(@status)
    drop_mentions_outside_community_group!(@status)
    drop_mentions_outside_chat_room!(@status)
    validate_group_chat!(@status)
    safeguard_private_mention_quote!(@status)
    attach_tagged_objects!(@status)
    attach_quote!(@status)

    antispam = Antispam.new(@status)
    antispam.local_preflight_check!

    # The following transaction block is needed to wrap the UPDATEs to
    # the media attachments when the status is created
    ApplicationRecord.transaction do
      @status.save!
      @community_group&.address!(@status, notify_all: @notify_community_group)
      attach_chat_room!
    end
  end

  # 커뮤 서버: 방을 나간 사람이나 참여자가 아닌 사람을 @로 불러도 볼 수 있게 되지 않는다.
  def drop_mentions_outside_chat_room!(status)
    return if @chat_room.nil?

    member_ids = @chat_room.active_memberships.pluck(:account_id).to_set
    outside = status.mentions.to_a.reject { |mention| member_ids.include?(mention.account_id) }
    status.mentions.delete(*outside) if outside.any?
  end

  # 커뮤 서버: 앱에서 여러 사람에게 새 DM을 보내면 그룹 채팅방이 되므로 "그룹 채팅 만들기" 권한이 있어야 한다.
  # 이미 있는 방에 이어 쓰는 것은 권한이 필요 없다.
  def validate_group_chat!(status)
    return unless @visibility&.to_sym == :direct && @chat_room.nil?
    return unless @in_reply_to.nil? || @in_reply_to.direct_visibility?

    recipients = status.mentions.map(&:account).select(&:local?).reject { |account| account.id == @account.id }.uniq(&:id)
    return if recipients.size < 2 || CommunityOperator.create_group_chats?(@account)

    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.group_forbidden')
  end

  # 메시지를 방에 넣는다. 채팅 화면 밖에서 새로 보낸 DM이면 방을 새로 만든다.
  # 공개 글 스레드에 단 DM은 그 스레드를 방으로 만들지 않는다.
  def attach_chat_room!
    return unless @status.direct_visibility?

    if @chat_room
      @chat_room.update!(last_message_at: @status.created_at)
      @chat_room.active_memberships.where(account_id: @account.id).update_all(last_read_status_id: @status.id)
    elsif @in_reply_to.nil? || @in_reply_to.direct_visibility?
      @chat_room = ChatRoom.adopt!(@status)
    end
  end

  # 커뮤 서버: 그룹 글에서 구성원이 아닌 사람을 @로 불러도 볼 수 있게 되지 않는다.
  # 글이 저장되면서 멘션도 저장되므로 그 전에 뺀다. 나머지 구성원은 저장한 뒤 CommunityGroup#address!가 넣는다.
  def drop_mentions_outside_community_group!(status)
    return if @community_group.nil?

    outside = status.mentions.to_a.reject { |mention| @community_group.reachable?(mention.account) }
    status.mentions.delete(*outside) if outside.any?
  end

  def safeguard_private_mention_quote!(status)
    return if @quoted_status.nil? || @visibility.to_sym != :direct

    # The mentions array test here is awkward because the relationship is not persisted at this time
    return if @quoted_status.account_id == @account.id || status.mentions.to_a.any? { |mention| mention.account_id == @quoted_status.account_id && !mention.silent }

    status.errors.add(:base, I18n.t('statuses.errors.quoted_user_not_mentioned'))
    raise ActiveRecord::RecordInvalid, status
  end

  def attach_quote!(status)
    return if @quoted_status.nil?

    status.quote = Quote.create(quoted_status: @quoted_status, status: status)
    status.quote.ensure_quoted_access

    status.quote.accept! if @quoted_status.local? && StatusPolicy.new(@status.account, @quoted_status).quote?
  end

  def attach_tagged_objects!(status)
    ProcessLinksService.new.call(status)
  end

  def safeguard_mentions!(status)
    return if @options[:allowed_mentions].nil?

    expected_account_ids = @options[:allowed_mentions].map(&:to_i)

    unexpected_accounts = status.mentions.map(&:account).to_a.reject { |mentioned_account| expected_account_ids.include?(mentioned_account.id) }
    return if unexpected_accounts.empty?

    raise UnexpectedMentionsError.new('Post would be sent to unexpected accounts', unexpected_accounts)
  end

  def schedule_status!
    status_for_validation = @account.statuses.build(status_attributes)
    safeguard_private_mention_quote!(status_for_validation)

    antispam = Antispam.new(status_for_validation)
    antispam.local_preflight_check!

    if status_for_validation.valid?
      # Marking the status as destroyed is necessary to prevent the status from being
      # persisted when the associated media attachments get updated when creating the
      # scheduled status.
      status_for_validation.destroy

      # The following transaction block is needed to wrap the UPDATEs to
      # the media attachments when the scheduled status is created

      ApplicationRecord.transaction do
        @status = @account.scheduled_statuses.create!(scheduled_status_attributes)
      end
    else
      raise ActiveRecord::RecordInvalid
    end
  rescue Antispam::SilentlyDrop
    @status = @account.scheduled_statuses.new(scheduled_status_attributes).tap(&:delete)
  end

  def postprocess_status!
    process_hashtags_service.call(@status)
    Trends.tags.register(@status)
    LinkCrawlWorker.perform_async(@status.id)
    DistributionWorker.perform_async(@status.id)
    process_email_subscriptions!
    ActivityPub::DistributionWorker.perform_async(@status.id)
    PollExpirationNotifyWorker.perform_at(@status.poll.expires_at, @status.poll.id) if @status.poll
    ActivityPub::QuoteRequestWorker.perform_async(@status.quote.id) if @status.quote&.quoted_status.present? && !@status.quote&.quoted_status&.local?
    @chat_room&.broadcast!
  end

  def process_email_subscriptions!
    return unless Rails.application.config.x.email_subscriptions && Setting.email_subscriptions &&
                  @status.public_visibility? && (!@status.reply? || @status.in_reply_to_account_id == @status.account_id) &&
                  @status.account.user_can?(:manage_email_subscriptions) &&
                  @status.account.user_email_subscriptions_enabled?

    # To allow e-mail grouping, pass the arguments via a redis set and schedule
    # a unique worker a few minutes in the future, in case the user makes subsequent
    # posts within that time window
    redis.sadd("email_subscriptions:#{@status.account_id}:next_batch", @status.id)
    redis.expire("email_subscriptions:#{@status.account_id}:next_batch", EMAIL_DISTRIBUTION_TTL)
    EmailDistributionWorker.perform_in(EMAIL_DISTRIBUTION_DELAY, @status.account_id)
  end

  def validate_media!
    if @options[:media_ids].blank? || !@options[:media_ids].is_a?(Enumerable)
      @media = []
      return
    end

    raise Mastodon::ValidationError, I18n.t('media_attachments.validations.too_many') if @options[:media_ids].size > Status::MEDIA_ATTACHMENTS_LIMIT

    @media = @account.media_attachments.where(status_id: nil).where(id: @options[:media_ids].take(Status::MEDIA_ATTACHMENTS_LIMIT).map(&:to_i))

    not_found_ids = @options[:media_ids].map(&:to_i) - @media.map(&:id)
    raise Mastodon::ValidationError, I18n.t('media_attachments.validations.not_found', ids: not_found_ids.join(', ')) if not_found_ids.any?

    raise Mastodon::ValidationError, I18n.t('media_attachments.validations.images_and_video') if @media.size > 1 && @media.find(&:audio_or_video?)
    raise Mastodon::ValidationError, I18n.t('media_attachments.validations.not_ready') if @media.any?(&:not_processed?)
  end

  def process_mentions_service
    ProcessMentionsService.new
  end

  def process_hashtags_service
    ProcessHashtagsService.new
  end

  def scheduled?
    @scheduled_at.present?
  end

  def idempotency_key
    "idempotency:status:#{@account.id}:#{@options[:idempotency]}"
  end

  def idempotency_given?
    @options[:idempotency].present?
  end

  def idempotency_duplicate
    if scheduled?
      @account.scheduled_statuses.find(@idempotency_duplicate)
    else
      @account.statuses.find(@idempotency_duplicate)
    end
  end

  def idempotency_duplicate?
    @idempotency_duplicate = redis.get(idempotency_key)
  end

  def with_idempotency
    return yield unless idempotency_given?

    with_redis_lock("idempotency:lock:status:#{@account.id}:#{@options[:idempotency]}") do
      raise IdempotencyError, idempotency_duplicate if idempotency_duplicate?

      yield

      redis.setex(idempotency_key, 3_600, @status.id)
    end
  end

  def scheduled_in_the_past?
    @scheduled_at.present? && @scheduled_at <= Time.now.utc
  end

  def bump_potential_friendship!
    return if !@status.reply? || @account.id == @status.in_reply_to_account_id

    ActivityTracker.increment('activity:interactions')
  end

  def status_attributes
    {
      text: @text,
      media_attachments: @media || [],
      ordered_media_attachment_ids: (@options[:media_ids] || []).map(&:to_i) & @media.map(&:id),
      thread: @in_reply_to,
      poll_attributes: poll_attributes,
      sensitive: @sensitive,
      spoiler_text: @options[:spoiler_text] || '',
      visibility: @visibility,
      community_group: @community_group,
      conversation_id: @chat_room&.conversation_id,
      language: valid_locale_cascade(@options[:language], @account.user&.preferred_posting_language, I18n.default_locale),
      application: @options[:application],
      rate_limit: @options[:with_rate_limit],
      quote_approval_policy: @options[:quote_approval_policy],
    }.compact
  end

  def scheduled_status_attributes
    {
      scheduled_at: @scheduled_at,
      media_attachments: @media || [],
      params: scheduled_options,
    }
  end

  def poll_attributes
    return if @options[:poll].blank?

    @options[:poll].merge(account: @account, voters_count: 0)
  end

  def scheduled_options
    @options.dup.tap do |options_hash|
      options_hash[:text]            = @text # 본문 없이 경고 문구만 쓴 글은 그 문구가 본문이 된다
      options_hash[:in_reply_to_id]  = options_hash.delete(:thread)&.id
      options_hash[:application_id]  = options_hash.delete(:application)&.id
      options_hash[:quoted_status_id] = options_hash.delete(:quoted_status)&.id
      options_hash[:community_group_id] = @community_group&.id # 게시할 때 그룹이 그대로인지 확인한다
      options_hash[:scheduled_at]    = nil
      options_hash[:idempotency]     = nil
      options_hash[:with_rate_limit] = false
    end
  end
end
