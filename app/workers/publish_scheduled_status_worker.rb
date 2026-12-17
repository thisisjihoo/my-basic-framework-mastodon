# frozen_string_literal: true

class PublishScheduledStatusWorker
  include Sidekiq::Worker

  sidekiq_options lock: :until_executed, lock_ttl: 1.hour.to_i

  def perform(scheduled_status_id)
    scheduled_status = ScheduledStatus.find(scheduled_status_id)

    # 대기열에 들어간 뒤 시간을 늦췄으면 그때 다시 온다(Scheduler::ScheduledStatusesScheduler).
    return true if scheduled_status.scheduled_at.future?

    # 원래 글이 없어졌거나 볼 수 없게 됐으면 쓴 글을 잃지 않게 예약을 남겨 둔다.
    options = options_with_objects(scheduled_status.params.with_indifferent_access) unless scheduled_status.account.user_disabled?
    return true if options && !related_statuses_visible?(scheduled_status.account, options)
    return true if options && !community_group_unchanged?(scheduled_status.account, options)

    scheduled_status.destroy!

    return true if options.nil?

    PostStatusService.new.call(scheduled_status.account, options)
  rescue ActiveRecord::RecordNotFound, ActiveRecord::RecordInvalid
    true
  end

  # 예약하는 동안 차단당하거나 공개 범위가 바뀌었을 수 있어서 게시할 때 다시 확인한다.
  def related_statuses_visible?(account, options)
    [options[:thread], options[:quoted_status]].compact.all? { |status| StatusPolicy.new(account, status).show? }
  end

  # 커뮤 서버: 예약하는 동안 그룹이 없어지거나 이름·권한이 바뀌었으면 게시하지 않고 남겨 둔다.
  # 그대로 올리면 그룹에게만 쓴 글이 다른 사람에게 보인다.
  def community_group_unchanged?(account, options)
    thread_group = options[:thread]&.proper&.community_group
    return false if thread_group&.discarded?

    tagged_group = CommunityGroup.tagged_by(account, options[:text], options[:spoiler_text])
    return false if thread_group && tagged_group && thread_group != tagged_group

    options[:community_group_id].nil? || options[:community_group_id] == (thread_group || tagged_group)&.id
  rescue Mastodon::ValidationError
    false
  end

  def options_with_objects(options)
    options.tap do |options_hash|
      options_hash[:application] = Doorkeeper::Application.find_by(id: options_hash.delete(:application_id)) if options[:application_id]
      options_hash[:thread]      = Status.find(options_hash.delete(:in_reply_to_id)) if options_hash[:in_reply_to_id]
      options_hash[:quoted_status] = Status.find(options_hash.delete(:quoted_status_id)) if options_hash[:quoted_status_id]
    end
  end
end
