# frozen_string_literal: true

class Settings::Preferences::AppearanceController < Settings::Preferences::BaseController
  private

  def after_update_redirect_path
    settings_preferences_appearance_path
  end

  # 글쓰기 기본값도 이 화면에서 정한다(posting_defaults와 같은 규칙).
  def user_params
    super.tap do |params|
      settings = params[:settings_attributes]
      settings[:default_quote_policy] = 'nobody' if settings.present? && settings[:default_privacy] == 'private'
    end
  end
end
