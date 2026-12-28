# frozen_string_literal: true

class AccountStatusesFilter
  KEYS = %i(
    pinned
    tagged
    only_media
    exclude_replies
    exclude_reblogs
    exclude_mentions
  ).freeze

  attr_reader :params, :account, :current_account

  def initialize(account, current_account, params = {})
    @account         = account
    @current_account = current_account
    @params          = params
  end

  def results
    scope = initial_scope

    scope.merge!(pinned_scope)     if pinned?
    scope.merge!(only_media_scope) if only_media?
    scope.merge!(no_replies_scope) if exclude_replies?
    scope.merge!(no_reblogs_scope) if exclude_reblogs?
    scope.merge!(hashtag_scope)    if tagged?
    scope.merge!(Status.without_mentions) if exclude_mentions?
    # 커뮤 서버: 채팅 메시지(DM)는 프로필에 넣지 않는다(채팅 화면에서만 본다). 그룹 글(limited)은 그대로 둔다.
    # merge!를 쓰면 같은 칸(visibility)의 앞 조건을 덮어쓰므로 where.not으로 더한다.
    scope.where.not(visibility: :direct)
  end

  private

  def initial_scope
    return Status.none if account.unavailable?

    if anonymous?
      account.statuses.distributable_visibility
    elsif author?
      exclude_direct? ? account.statuses.where(visibility: %i(public unlisted private)) : account.statuses.all # NOTE: #merge! does not work without the #all
    elsif view_all? && (operator? || !blocked?)
      # 커뮤 서버: 모든 글 열람 권한자(소유자 포함)는 작성자 본인과 같은 범위(모든 공개 범위)를 본다.
      # 글쓴이의 차단은 소유자만 무시한다. 뮤트·차단한 사람의 글을 부스트한 것은 다른 사람처럼 걸러 낸다.
      scope = exclude_direct? ? account.statuses.where(visibility: %i(public unlisted private)) : account.statuses.all
      scope.merge!(filtered_reblogs_scope) if reblogs_may_occur?
      scope
    elsif blocked?
      Status.none
    else
      filtered_scope
    end
  end

  def filtered_scope
    scope = account.statuses

    if exclude_direct? && follower?
      scope = scope.list_eligible_visibility
    elsif exclude_direct?
      scope = account.statuses.left_outer_joins(:mentions)
      scope.merge!(scope.distributable_visibility.or(scope.where(visibility: :private).where(mentions: { account_id: current_account.id })).group(Status.arel_table[:id]))
    else
      scope = account.statuses.left_outer_joins(:mentions)
      scope.merge!(visibility_scope(scope).or(scope.where(mentions: { account_id: current_account.id })).group(Status.arel_table[:id]))
    end

    scope.merge!(filtered_reblogs_scope) if reblogs_may_occur?

    # 커뮤 서버: 멘션 기록이 남아 있어도 지금 볼 수 없는 그룹 글은 뺀다.
    # 원래 글을 볼 수 없는 팔로워 전용 글의 부스트도 뺀다.
    scope.merge(Status.without_hidden_group_posts(current_account)).merge(Status.without_hidden_private_reblogs(current_account))
  end

  def visibility_scope(scope)
    if follower?
      scope.list_eligible_visibility
    else
      scope.distributable_visibility
    end
  end

  def filtered_reblogs_scope
    scope = Status.left_outer_joins(reblog: :account)
    scope
      .where(reblog_of_id: nil)
      .or(
        scope
          # This is basically `Status.not_domain_blocked_by_account(current_account)`
          # and `Status.not_excluded_by_account(current_account)` but on the
          # `reblog` association. Unfortunately, there seem to be no clean way
          # to re-use those scopes in our case.
          .where(reblog: { accounts: { domain: nil } }).or(scope.where.not(reblog: { accounts: { domain: current_account.excluded_from_timeline_domains } }))
          .where.not(reblog: { account_id: current_account.excluded_from_timeline_account_ids })
      )
  end

  def only_media_scope
    Status.without_empty_attachments.joins(:media_attachments).merge(account.media_attachments).group(Status.arel_table[:id])
  end

  def no_replies_scope
    Status.without_replies
  end

  def no_reblogs_scope
    Status.without_reblogs
  end

  def pinned_scope
    account.pinned_statuses.group(Status.arel_table[:id], StatusPin.arel_table[:created_at])
  end

  def hashtag_scope
    tag = Tag.find_normalized(params[:tagged])

    if tag
      Status.tagged_with(tag.id)
    else
      Status.none
    end
  end

  def anonymous?
    current_account.nil?
  end

  def author?
    current_account.id == account.id
  end

  def blocked?
    account.blocking?(current_account) || (current_account.domain.present? && account.domain_blocking?(current_account.domain))
  end

  def follower?
    current_account.following?(account)
  end

  def reblogs_may_occur?
    !exclude_reblogs? && !only_media? && !tagged?
  end

  def pinned?
    truthy_param?(:pinned)
  end

  def only_media?
    truthy_param?(:only_media)
  end

  def view_all?
    CommunityOperator.view_all?(current_account)
  end

  def operator?
    CommunityOperator.operator?(current_account)
  end

  def exclude_direct?
    truthy_param?(:exclude_direct)
  end

  def exclude_replies?
    truthy_param?(:exclude_replies)
  end

  def exclude_reblogs?
    truthy_param?(:exclude_reblogs)
  end

  # 커뮤 서버: 프로필의 게시물 탭(아무도 멘션하지 않은 글만)
  def exclude_mentions?
    truthy_param?(:exclude_mentions)
  end

  def tagged?
    params[:tagged].present?
  end

  def truthy_param?(key)
    ActiveModel::Type::Boolean.new.cast(params[key])
  end
end
