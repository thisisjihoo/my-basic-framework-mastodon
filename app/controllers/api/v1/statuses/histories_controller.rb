# frozen_string_literal: true

class Api::V1::Statuses::HistoriesController < Api::V1::Statuses::BaseController
  before_action -> { authorize_if_got_token! :read, :'read:statuses' }
  # 커뮤 서버: 수정 표시를 숨기므로 수정 기록은 운영 계정만 볼 수 있다.
  # 다른 사람에게는 기록이 있는지조차 알리지 않도록 404로 답한다.
  before_action :require_operator!

  def show
    cache_if_unauthenticated!
    render json: status_edits, each_serializer: REST::StatusEditSerializer
  end

  private

  def require_operator!
    not_found unless CommunityOperator.operator?(current_account)
  end

  def status_edits
    @status.edits.ordered.includes(:account, status: [:account]).to_a.presence || [@status.build_snapshot(at_time: @status.edited_at || @status.created_at)]
  end
end
