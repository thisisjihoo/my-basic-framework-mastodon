# frozen_string_literal: true

# 커뮤 서버: 그룹에서 빠진 사람에게 남아 있는 그룹 글의 흔적을 지운다.
# 볼 수 있는지는 StatusPolicy가 막지만, 알림과 홈 피드는 이미 만들어 둔 목록을 그대로 보여 주기 때문이다.
# 북마크와 마음은 지우지 않고 목록에서만 뺀다(Status.without_hidden_group_posts). 다시 들어오면 되살아난다.
class CommunityGroupCleanup
  include Redisable

  def initialize(group, account)
    @group   = group
    @account = account
  end

  def revoke!
    mentions = Mention.where(account_id: @account.id, status_id: statuses.select(:id))

    notifications = Notification.where(account_id: @account.id)
    notifications.where(activity_type: 'Mention', activity_id: mentions.select(:id)).delete_all
    notifications.where(activity_type: 'Status', activity_id: statuses.select(:id)).delete_all
    notifications.where(activity_type: 'Poll', activity_id: Poll.where(status_id: statuses.select(:id)).select(:id)).delete_all
    notifications.where(activity_type: 'Quote', activity_id: Quote.where(status_id: statuses.select(:id)).select(:id)).delete_all

    mentions.delete_all
    CustomFilterStatus.where(status_id: statuses.select(:id), custom_filter_id: CustomFilter.where(account_id: @account.id).select(:id)).destroy_all
    refresh_notification_requests!
  end

  def remove_from_home!
    ids = redis.zrange(FeedManager.instance.key(:home, @account.id), 0, -1)

    statuses.where(id: ids).find_each { |status| FeedManager.instance.unpush_from_home(@account, status) }
  end

  private

  # 본인이 쓴 글은 그룹에서 빠져도 계속 본다.
  def statuses
    Status.unscoped.where(community_group_id: @group.id).where.not(account_id: @account.id)
  end

  # 걸러 둔 알림 목록은 사람마다 마지막 글을 보여 준다.
  def refresh_notification_requests!
    NotificationRequest.where(account_id: @account.id, last_status_id: statuses.select(:id)).find_each do |request|
      latest = Notification
        .where(account_id: @account.id, from_account_id: request.from_account_id, type: [:mention, :quote], filtered: true)
        .order(id: :desc)
        .first&.target_status

      if latest
        request.update!(last_status: latest)
      else
        request.destroy!
      end
    end
  end
end
