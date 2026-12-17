# frozen_string_literal: true

# 커뮤 서버: 글쓰기에서 '@'를 치면 뜨는 사람 추천(MentionSuggestionsQuery). 이 서버 계정만 나온다.
class Api::V1::MentionSuggestionsController < Api::BaseController
  before_action -> { doorkeeper_authorize! :read, :'read:accounts' }
  before_action :require_user!

  def index
    @accounts = MentionSuggestionsQuery.new(current_account, params[:q]).call.limit(limit_param(DEFAULT_ACCOUNTS_LIMIT))
    render json: @accounts, each_serializer: REST::AccountSerializer
  end
end
