# frozen_string_literal: true

class HomeFeed < Feed
  def initialize(account)
    @account = account
    super(:home, account.id)
  end

  # 커뮤 서버: 모든 글 열람 권한자(소유자 포함)는 팔로우와 상관없이 서버의 모든 로컬 글(모든 공개 범위)을 본다.
  # Redis 피드는 팔로우한 사람의 글만 받으므로 데이터베이스에서 직접 읽는다.
  def get(limit, max_id = nil, since_id = nil, min_id = nil)
    return from_redis_without_hidden_reblogs(limit.to_i, max_id, since_id, min_id) unless reads_from_database?

    from_database(limit.to_i, max_id, since_id, min_id)
  end

  # 커뮤 서버: 퍼블릭 탭에 쓰는 한 번에 읽는 개수와 최대 반복 횟수.
  # 홈 피드는 Redis에 최대 FeedManager::MAX_ITEMS(800)개까지 있으므로 끝까지 훑을 수 있다.
  UNMENTIONED_BATCH_SIZE = 40
  UNMENTIONED_MAX_BATCHES = 20

  # 커뮤 서버: 모든 글 열람 권한자의 홈에서 겹치는 부스트를 빼고 limit을 채울 때 최대 반복 횟수.
  OPERATOR_MAX_BATCHES = 20

  # 커뮤 서버: Redis 홈에서 숨길 부스트를 빼고 limit을 채울 때 최대 반복 횟수.
  HIDDEN_REBLOG_MAX_BATCHES = 20

  # 커뮤 서버: 홈 피드에서 아무도 멘션하지 않은 글만 돌려준다(퍼블릭 탭).
  # 다른 사람에게 단 답글은 멘션이 없어도(@를 지웠거나 멘션이 인정되지 않은 경우) 뺀다.
  # 자기 글에 이어 쓴 타래는 남긴다. 부스트는 원글로 판단한다.
  # 걸러진 만큼 피드를 더 읽어 limit을 채운다.
  # 결과는 #get과 같이 최신순이다.
  def get_without_mentions(limit, max_id = nil, since_id = nil, min_id = nil)
    limit = limit.to_i
    return from_database(limit, max_id, since_id, min_id, scope: operator_unmentioned_scope) if reads_from_database?

    forward = min_id.present?
    found   = []

    UNMENTIONED_MAX_BATCHES.times do
      batch = get(UNMENTIONED_BATCH_SIZE, max_id, since_id, min_id).to_a
      break if batch.empty?

      found.concat(without_mentions(batch))
      break if found.size >= limit

      if forward
        min_id = batch.map(&:id).max
      else
        max_id = batch.map(&:id).min
      end
    end

    # min_id로 앞으로 넘길 때는 min_id에 가장 가까운(가장 오래된) 글부터 고른다.
    found = found.sort_by(&:id)
    picked = forward ? found.first(limit) : found.last(limit)
    picked.reverse
  end

  # 공식 홈 피드와 같은 규칙: 원글이나 같은 글의 다른 부스트가 바로 앞
  # FeedManager::REBLOG_FALLOFF(80)개 안에 있으면 부스트를 다시 보여 주지 않는다.
  # 환경설정 "타임라인에서 부스트 묶기"를 끈 사람은 모두 보여 준다.
  def duplicate_reblog?(status)
    duplicate_reblog_ids([status]).include?(status.id)
  end

  # 여러 글을 한 번에 검사한다. 부스트 수와 상관없이 쿼리 1번이다.
  # 부스트마다 바로 앞 REBLOG_FALLOFF개만 보는 상관 서브쿼리라, 부스트끼리 멀리 떨어져 있어도
  # 그 사이 글을 전부 읽지 않는다.
  # @return [Set<Integer>] 다시 보여 주지 않을 부스트의 ID
  def duplicate_reblog_ids(statuses)
    reblogs = statuses.select(&:reblog?)
    return Set.new if reblogs.empty? || @account.user&.aggregates_reblogs? == false

    values = reblogs.map { |status| "(#{status.id.to_i}::bigint, #{status.reblog_of_id.to_i}::bigint)" }.join(', ')
    window = operator_scope
      .where('statuses.id < candidates.id')
      .reorder(id: :desc)
      .limit(FeedManager::REBLOG_FALLOFF)
      .select(:id, :reblog_of_id)

    Status.connection.select_values(<<~SQL.squish).to_set(&:to_i)
      SELECT candidates.id FROM (VALUES #{values}) AS candidates(id, reblog_of_id)
      WHERE EXISTS (
        SELECT 1 FROM (#{window.to_sql}) AS recent
        WHERE recent.id = candidates.reblog_of_id OR recent.reblog_of_id = candidates.reblog_of_id
      )
    SQL
  end

  def async_refresh
    @async_refresh ||= AsyncRefresh.new(redis_regeneration_key)
  end

  def regenerating?
    async_refresh.running?
  rescue Redis::CommandError
    retry if upgrade_redis_key!
  end

  def regeneration_in_progress!
    @async_refresh = AsyncRefresh.create(redis_regeneration_key)
  rescue Redis::CommandError
    upgrade_redis_key!
  end

  def regeneration_finished!
    async_refresh.finish!
  rescue Redis::CommandError
    retry if upgrade_redis_key!
  end

  private

  # 모든 글 열람 권한자(소유자 포함)의 홈은 Redis가 아니라 데이터베이스에서 읽는다(#get).
  def reads_from_database?
    CommunityOperator.view_all?(@account)
  end

  # 모든 글 열람 권한자의 홈에 들어갈 수 있는 글: 로컬 글 전체에서 정지된 계정의 글, 차단·뮤트한 계정의 글과
  # 그 계정의 글을 부스트한 것을 뺀다. 채팅 메시지(DM)는 채팅 화면에서만 보므로 뺀다.
  def operator_scope
    excluded_ids = @account.excluded_from_timeline_account_ids

    hidden_original_ids = Status.where(account_id: excluded_ids)
      .or(Status.where.not(account_id: Account.without_suspended.select(:id)))
      .select(:id)

    Status.local
      .where.not(visibility: :direct)
      .where(account_id: Account.without_suspended.select(:id))
      .where.not(account_id: excluded_ids)
      # reblog_of_id가 NULL인 일반 글이 NOT IN에서 빠지지 않도록 따로 허용한다.
      .where('statuses.reblog_of_id IS NULL OR statuses.reblog_of_id NOT IN (:ids)', ids: hidden_original_ids)
  end

  # 퍼블릭 탭용: operator_scope에서 아무도 멘션하지 않은 글만 데이터베이스에서 바로 고른다.
  # 기준은 Status.without_mentions에 있고 프로필 게시물 탭(AccountStatusesFilter)과 같이 쓴다.
  # 홈 전체를 읽은 뒤 거르면 최근 글이 전부 답글일 때 퍼블릭 탭이 중간에 끝나므로 이렇게 한다.
  def operator_unmentioned_scope
    operator_scope.without_mentions
  end

  # 겹치는 부스트를 빼고 나서도 limit을 채우도록 더 읽는다.
  def from_database(limit, max_id, since_id, min_id, scope: operator_scope)
    forward = min_id.present?
    found   = []

    OPERATOR_MAX_BATCHES.times do
      batch = scope.to_a_paginated_by_id(limit, max_id: max_id, since_id: since_id, min_id: min_id)
      break if batch.empty?

      duplicates = duplicate_reblog_ids(batch)
      found.concat(batch.reject { |status| duplicates.include?(status.id) })
      break if found.size >= limit || batch.size < limit

      if forward
        min_id = batch.map(&:id).max
      else
        max_id = batch.map(&:id).min
      end
    end

    found = found.sort_by(&:id)
    (forward ? found.first(limit) : found.last(limit)).reverse
  end

  # 커뮤 서버: 넣은 뒤에 원래 글쓴이를 언팔로우했으면 그 팔로워 전용 글의 부스트는 읽을 때 뺀다.
  # 뺀 만큼 더 읽어 limit을 채운다(빈 페이지가 나오면 웹이 홈 끝으로 알고 더 불러오지 않음).
  # 볼 수 있는지는 배치마다 쿼리 한 번으로 고른다.
  def from_redis_without_hidden_reblogs(limit, max_id, since_id, min_id)
    forward   = min_id.present?
    found     = []
    redis_get = Feed.instance_method(:get).bind(self)

    HIDDEN_REBLOG_MAX_BATCHES.times do
      batch = redis_get.call(limit, max_id, since_id, min_id).to_a
      break if batch.empty?

      visible = Status.where(id: batch.map(&:id)).without_hidden_private_reblogs(@account).reorder(nil).pluck(:id).to_set
      found.concat(batch.select { |status| visible.include?(status.id) })
      break if found.size >= limit || batch.size < limit

      if forward
        min_id = batch.map(&:id).max
      else
        max_id = batch.map(&:id).min
      end
    end

    found = found.sort_by(&:id)
    (forward ? found.first(limit) : found.last(limit)).reverse
  end

  # Redis 피드에서 읽은 글을 같은 기준(Status.without_mentions)으로 거른다. 순서는 그대로 둔다.
  def without_mentions(statuses)
    ids = Status.without_mentions.where(id: statuses.map(&:id)).reorder(nil).pluck(:id).to_set

    statuses.select { |status| ids.include?(status.id) }
  end

  def redis_regeneration_key
    @redis_regeneration_key = "account:#{@account.id}:regeneration"
  end

  def upgrade_redis_key!
    if redis.type(redis_regeneration_key) == 'string'
      redis.del(redis_regeneration_key)
      regeneration_in_progress!
      true
    end
  end
end
