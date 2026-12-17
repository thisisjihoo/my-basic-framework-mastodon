# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Settings preferences appearance page' do
  let(:user) { Fabricate :user }

  before { sign_in user }

  it 'Views and updates user prefs' do
    visit settings_preferences_appearance_path

    # 자주 쓰지 않는 설정은 접혀 있다.
    find('summary', text: I18n.t('community_settings.appearance.more')).click

    expect(page)
      .to have_private_cache_control
      .and have_field(confirm_reblog_field)
    # 이 서버는 항상 한 열 화면만 써서 고급 웹 인터페이스 설정이 없다.
    expect(page)
      .to have_no_field(advanced_layout_field)

    check confirm_reblog_field
    uncheck confirm_delete_field

    expect { save_changes }
      .to change { user.reload.settings['web.reblog_modal'] }.to(true)
      .and(change { user.reload.settings['web.delete_modal'] }.to(false))
    expect(page)
      .to have_title(I18n.t('community_settings.menu.appearance'))
  end

  def save_changes
    click_on submit_button
  end

  def confirm_delete_field
    form_label('defaults.setting_delete_modal')
  end

  def confirm_reblog_field
    form_label('defaults.setting_boost_modal')
  end

  def advanced_layout_field
    form_label('defaults.setting_advanced_layout')
  end
end
