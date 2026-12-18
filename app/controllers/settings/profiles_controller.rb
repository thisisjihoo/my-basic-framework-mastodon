# frozen_string_literal: true

class Settings::ProfilesController < Settings::BaseController
  before_action :set_account

  def show
    @account.build_fields
  end

  def update
    save_chat_settings!

    if UpdateAccountService.new.call(@account, account_params)
      ActivityPub::UpdateDistributionWorker.perform_in(ActivityPub::UpdateDistributionWorker::DEBOUNCE_DELAY, @account.id)
      redirect_to settings_profile_path, notice: I18n.t('generic.changes_saved_msg')
    else
      @account.build_fields
      render :show
    end
  end

  private

  def account_params
    params.expect(account: [:display_name, :note, :avatar, :header, :bot, :locked, fields_attributes: [[:name, :value]]])
  end

  # 커뮤 서버: 채팅 "메시지 읽음 표시"(사용자 설정)도 이 화면에서 저장한다.
  def save_chat_settings!
    value = params.permit(account: { settings: [:chat_read_receipts] }).dig(:account, :settings, :chat_read_receipts)
    return if value.nil?

    current_user.settings.update(chat_read_receipts: value)
    current_user.save!
  end

  def set_account
    @account = current_account
  end
end
