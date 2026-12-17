# frozen_string_literal: true

# 커뮤 서버: 그룹 구성원. 목록은 운영 계정만 본다.
# 추가와 빼기는 이미 구성원인지와 상관없이 응답이 같다(권한자에게 소속 여부를 알려 주지 않는다).
class Api::V1::CommunityGroups::MembersController < Api::BaseController
  include Authorization

  before_action -> { doorkeeper_authorize! :read, :'read:accounts' }, only: :show
  before_action -> { doorkeeper_authorize! :write, :'write:accounts' }, except: :show
  before_action :require_user!
  before_action -> { authorize :community_group, :view_members? }, only: :show
  before_action -> { authorize :community_group, :manage? }, except: :show
  before_action :set_group

  def show
    @accounts = @group.accounts.includes(:account_stat, user: :role).order(:username)
    render json: @accounts, each_serializer: REST::AccountSerializer
  end

  def create
    @group.add_member!(CommunityGroup.eligible_accounts.find(params[:account_id]))
    render_empty
  end

  def destroy
    @group.remove_member!(Account.local.find(params[:account_id]))
    render_empty
  end

  private

  def set_group
    @group = CommunityGroup.kept.find(params[:community_group_id])
  end
end
