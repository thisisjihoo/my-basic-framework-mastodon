# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Settings preferences notifications page' do
  let(:user) { Fabricate :user }

  before { sign_in user }

  it 'Views and updates user prefs' do
    visit settings_preferences_notifications_path

    expect(page)
      .to have_private_cache_control

    select I18n.t('community_settings.notifications.policies.drop'), from: I18n.t('community_settings.notifications.for_not_following')

    expect { click_on submit_button }
      .to change { NotificationPolicy.find_by(account: user.account)&.for_not_following }.to('drop')
    expect(page)
      .to have_title(I18n.t('community_settings.menu.notifications'))
  end
end
