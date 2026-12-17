# frozen_string_literal: true

module Admin
  class Users::RolesController < BaseController
    before_action :set_user

    def show
      authorize @user, :change_role?
    end

    def update
      authorize @user, :change_role?

      @user.current_account = current_account

      if @user.update(resource_params)
        log_action :change_role, @user
        redirect_after_update
      else
        render :show
      end
    end

    private

    # 커뮤 서버: 서버원 관리 목록에서 바꾸면 보던 목록으로 돌아간다.
    def redirect_after_update
      notice = I18n.t('admin.accounts.change_role.changed_msg')

      if params[:from] == 'members'
        redirect_back_or_to admin_accounts_path(origin: 'local'), allow_other_host: false, notice:
      else
        redirect_to admin_account_path(@user.account_id), notice:
      end
    end

    def set_user
      @user = User.find(params[:user_id])
    end

    def resource_params
      params
        .expect(user: [:role_id])
    end
  end
end
