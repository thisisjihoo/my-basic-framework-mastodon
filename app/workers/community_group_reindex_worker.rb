# frozen_string_literal: true

# 커뮤 서버: 구성원이 바뀌면 그 그룹의 글을 누가 검색할 수 있는지 색인을 고친다.
# 색인이 늦어도 검색 결과는 StatusFilter가 한 번 더 거르므로 빠진 사람에게 보이지 않는다.
class CommunityGroupReindexWorker
  include Sidekiq::Worker

  sidekiq_options queue: 'pull', lock: :until_executing, lock_ttl: 1.hour.to_i

  def perform(community_group_id)
    Status.where(community_group_id: community_group_id).in_batches do |statuses|
      StatusesIndex.import(statuses.pluck(:id))
    end
  end
end
