# frozen_string_literal: true

class Settings::Preferences::NotificationsController < Settings::Preferences::BaseController
  POLICY_ATTRIBUTES = %w(for_not_following for_not_followers for_new_accounts).freeze

  before_action :set_notification_policy

  def update
    if @notification_policy.update(notification_policy_params) && (params[:user].blank? || current_user.update(user_params))
      redirect_to after_update_redirect_path, notice: I18n.t('generic.changes_saved_msg')
    else
      render :show
    end
  end

  private

  def after_update_redirect_path
    settings_preferences_notifications_path
  end

  def set_notification_policy
    @notification_policy = NotificationPolicy.find_or_initialize_by(account: current_account)
  end

  # 정해진 값이 아니면 무시한다(enum에 없는 값은 오류를 낸다).
  def notification_policy_params
    params
      .fetch(:notification_policy, {})
      .permit(*POLICY_ATTRIBUTES)
      .select { |_, value| NotificationPolicy.for_not_followings.key?(value) }
  end
end
