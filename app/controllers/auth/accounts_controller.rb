# frozen_string_literal: true

# 계정 전환: 이 브라우저에 로그인해 둔 계정 보기·전환·추가·빼기
class Auth::AccountsController < ApplicationController
  include BrowserAccountsConcern

  layout 'auth'

  # 사용 중지된 계정에서도 다른 계정으로 옮겨 갈 수 있어야 한다.
  skip_before_action :require_functional!

  before_action :set_browser_session, only: [:update, :destroy]

  def index
    respond_to do |format|
      format.html { redirect_to new_user_session_path unless user_signed_in? }
      format.json { render json: accounts_json }
    end
  end

  # 기존 계정 추가: 지금 계정은 남겨 두고 로그인 화면으로 간다.
  def create
    return respond_with_path(auth_accounts_path) if browser_sessions.size >= MAX_BROWSER_ACCOUNTS

    remember_browser_sessions!
    leave_current_session!
    respond_with_path(new_user_session_path)
  end

  def update
    # 앱 연결 중 로그인 화면에서 골랐을 때는 하던 일로 돌아간다.
    return_path = stored_location_for(:user) unless user_signed_in?

    remember_browser_sessions!
    enter_browser_session!(@browser_session) unless @browser_session == current_browser_session
    respond_with_path(return_path || root_path)
  end

  # 쓰고 있는 계정은 로그아웃으로 뺀다.
  def destroy
    @browser_session.destroy! unless @browser_session == current_browser_session
    respond_with_path(user_signed_in? ? auth_accounts_path : new_user_session_path)
  end

  def destroy_all
    sessions = browser_sessions
    remember_browser_sessions!
    sign_out_all_scopes(false)
    reset_session
    sessions.each { |session| SessionActivation.deactivate(session.session_id) }
    forget_browser_sessions!
    respond_with_path(new_user_session_path)
  end

  private

  def set_browser_session
    @browser_session = browser_sessions.find { |session| session.user.account_id.to_s == params[:id] }
    not_found if @browser_session.nil?
  end

  def accounts_json
    {
      accounts: ActiveModelSerializers::SerializableResource.new(
        browser_sessions.map { |session| session.user.account },
        each_serializer: REST::AccountSerializer,
        scope: current_user,
        scope_name: :current_user
      ),
      max: MAX_BROWSER_ACCOUNTS,
    }
  end

  def respond_with_path(path)
    respond_to do |format|
      format.html { redirect_to path, status: 303 }
      format.json { render json: { redirect_to: path } }
    end
  end
end
