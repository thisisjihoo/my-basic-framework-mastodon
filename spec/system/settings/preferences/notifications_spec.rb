# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Settings preferences notifications page' do
  # 이메일 알림 설정은 관리 권한이 있는 사람에게만 보인다.
  let(:user) { Fabricate :owner_user }

  before { sign_in user }

  it 'Views and updates user prefs' do
    visit settings_preferences_notifications_path

    expect(page)
      .to have_private_cache_control

    uncheck notifications_report_field

    expect { click_on submit_button }
      .to change { user.reload.settings['notification_emails.report'] }.to(false)
    expect(page)
      .to have_title(I18n.t('community_settings.menu.notifications'))
  end

  def notifications_report_field
    form_label('notification_emails.report')
  end
end
