# frozen_string_literal: true

# 커뮤 서버: 그룹 목록·만들기·이름 바꾸기·삭제
class Api::V1::CommunityGroupsController < Api::BaseController
  include Authorization

  before_action -> { doorkeeper_authorize! :read, :'read:accounts' }, only: [:index, :show]
  before_action -> { doorkeeper_authorize! :write, :'write:accounts' }, except: [:index, :show]
  before_action :require_user!
  before_action -> { authorize :community_group, :manage? }
  before_action :set_group, except: [:index, :create]

  # 이름을 못 쓰는 이유를 입력칸 아래에 그대로 보여 줄 수 있게 첫 문장만 보낸다.
  rescue_from ActiveRecord::RecordInvalid do |e|
    # 여기는 언어 설정(around_action) 밖이라 이용자 언어를 다시 맞춘다.
    set_locale { render json: { error: e.record.errors.first&.message || e.to_s }, status: 422 }
  end

  def index
    groups = CommunityGroup.kept.alphabetic
    groups = groups.includes(:memberships) if CommunityOperator.operator?(current_account)
    render json: groups, each_serializer: REST::CommunityGroupSerializer
  end

  def show
    render json: @group, serializer: REST::CommunityGroupSerializer
  end

  def create
    accounts = CommunityGroup.eligible_accounts.where(id: Array(params[:account_ids]).map(&:to_s))
    @group = CommunityGroup.new(name: params[:name].to_s)

    CommunityGroup.transaction do
      @group.save!
      accounts.each { |account| @group.memberships.create!(account: account) }
    end

    render json: @group, serializer: REST::CommunityGroupSerializer
  end

  def update
    @group.update!(name: params[:name].to_s)
    render json: @group, serializer: REST::CommunityGroupSerializer
  end

  def destroy
    @group.dissolve!
    render_empty
  end

  private

  def set_group
    @group = CommunityGroup.kept.find(params[:id])
  end
end
