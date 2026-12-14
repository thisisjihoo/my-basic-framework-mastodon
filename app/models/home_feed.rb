# frozen_string_literal: true

class HomeFeed < Feed
  def initialize(account)
    @account = account
    super(:home, account.id)
  end

  # 커뮤 서버: 운영 계정은 팔로우와 상관없이 서버의 모든 로컬 글(모든 공개 범위)을 본다.
  # Redis 피드는 팔로우한 사람의 글만 받으므로 데이터베이스에서 직접 읽는다.
  def get(limit, max_id = nil, since_id = nil, min_id = nil)
    return super unless CommunityOperator.operator?(@account)

    from_database(limit.to_i, max_id, since_id, min_id)
  end

  # 커뮤 서버: 퍼블릭 탭에 쓰는 한 번에 읽는 개수와 최대 반복 횟수.
  # 홈 피드는 Redis에 최대 FeedManager::MAX_ITEMS(800)개까지 있으므로 끝까지 훑을 수 있다.
  UNMENTIONED_BATCH_SIZE = 40
  UNMENTIONED_MAX_BATCHES = 20

  # 커뮤 서버: 홈 피드에서 아무도 멘션하지 않은 글만 돌려준다(퍼블릭 탭).
  # 다른 사람에게 단 답글은 멘션이 없어도(@를 지웠거나 멘션이 인정되지 않은 경우) 뺀다.
  # 자기 글에 이어 쓴 타래는 남긴다. 부스트는 원글로 판단한다.
  # 걸러진 만큼 피드를 더 읽어 limit을 채운다.
  # 결과는 #get과 같이 최신순이다.
  def get_without_mentions(limit, max_id = nil, since_id = nil, min_id = nil)
    limit   = limit.to_i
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

  def from_database(limit, max_id, since_id, min_id)
    Status.local
      .where.not(account_id: @account.excluded_from_timeline_account_ids)
      .to_a_paginated_by_id(limit, max_id: max_id, since_id: since_id, min_id: min_id)
  end

  def without_mentions(statuses)
    originals = statuses.map { |status| status.reblog || status }
    mentioned_ids = Mention.where(status_id: originals.map(&:id)).distinct.pluck(:status_id).to_set

    statuses.reject do |status|
      original = status.reblog || status
      mentioned_ids.include?(original.id) || reply_to_someone_else?(original)
    end
  end

  def reply_to_someone_else?(status)
    status.in_reply_to_id.present? && status.in_reply_to_account_id != status.account_id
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
