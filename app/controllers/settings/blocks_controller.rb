# frozen_string_literal: true

class Settings::BlocksController < Settings::BaseController
  PER_PAGE = 40

  def index
    @accounts = current_account.blocking.page(params[:page]).per(PER_PAGE)
  end

  def destroy
    UnblockService.new.call(current_account, current_account.blocking.find(params[:id]))
    redirect_to settings_blocks_path, notice: I18n.t('community_settings.blocks.unblocked'), status: 303
  end
end
