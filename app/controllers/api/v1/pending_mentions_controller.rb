# frozen_string_literal: true

# 커뮤 서버: 답장할 멘션 목록(PendingMentionsQuery).
class Api::V1::PendingMentionsController < Api::BaseController
  before_action -> { doorkeeper_authorize! :read, :'read:statuses' }
  before_action :require_user!
  after_action :insert_pagination_headers, unless: -> { @statuses.empty? }

  def index
    @statuses = load_statuses
    render json: @statuses, each_serializer: REST::StatusSerializer, relationships: StatusRelationshipsPresenter.new(@statuses, current_user&.account_id)
  end

  private

  def load_statuses
    preload_collection(paginated_statuses, Status)
  end

  def paginated_statuses
    PendingMentionsQuery.new(current_account).call.to_a_paginated_by_id(
      limit_param(DEFAULT_STATUSES_LIMIT),
      params_slice(:max_id, :since_id, :min_id)
    )
  end

  def next_path
    api_v1_pending_mentions_url pagination_params(max_id: pagination_max_id) if records_continue?
  end

  def prev_path
    api_v1_pending_mentions_url pagination_params(min_id: pagination_since_id)
  end

  def pagination_collection
    @statuses
  end

  def records_continue?
    @statuses.size == limit_param(DEFAULT_STATUSES_LIMIT)
  end
end
