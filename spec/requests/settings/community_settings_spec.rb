# frozen_string_literal: true

require 'rails_helper'

# 이 서버의 환경설정 화면(시안: docs/design/Settings.dc.html)
RSpec.describe 'Community settings' do
  let(:user) { Fabricate(:user) }
  let(:account) { user.account }

  before { sign_in user }

  def menu_links
    response.parsed_body.css('.settings-menu nav a').pluck('href')
  end

  describe 'menu' do
    it 'shows only the pages this server uses' do
      get settings_profile_path

      expect(response).to have_http_status(200)
      expect(menu_links)
        .to eq([settings_profile_path, settings_preferences_appearance_path, filters_path, settings_blocks_path, settings_preferences_notifications_path, edit_user_registration_path, destroy_user_session_path])
    end

    it 'opens every page of the menu without missing translations' do
      get edit_user_registration_path
      paths = menu_links - [destroy_user_session_path]
      expect(paths).to include(settings_login_activities_path, settings_delete_path)
      expect(paths).to_not include(settings_imports_path, settings_export_path, settings_applications_path, statuses_cleanup_path)

      paths.each do |path|
        get path
        follow_redirect! if response.redirect? # 2단계 인증은 설정 전이면 시작 화면으로 간다
        expect(response).to have_http_status(200), path
        expect(response.body).to_not match(/translation[ _]missing/i), path
      end
    end

    it 'shows follow requests in the rail only when there are any' do
      get settings_profile_path
      expect(response.parsed_body.css('.community-rail a[href="/follow_requests"]')).to be_empty

      Fabricate(:follow_request, target_account: account)
      get settings_profile_path
      expect(response.parsed_body.css('.community-rail a[href="/follow_requests"] .community-rail__badge').text).to eq('1')
    end

    context 'when the user is the owner' do
      let(:user) { Fabricate(:owner_user) }

      it 'shows invites and the admin menus' do
        get settings_profile_path

        expect(menu_links).to include(invites_path, admin_reports_path)
        expect(menu_links).to_not include(sidekiq_path, pghero_path)
      end
    end
  end

  describe 'PUT /settings/profile' do
    it 'changes the private account setting, bio and extra fields' do
      put settings_profile_path, params: { account: { display_name: 'Chara', note: 'Hello', locked: '1', fields_attributes: { '0' => { name: 'Age', value: '17' }, '1' => { name: '', value: '' } } } }

      expect(response).to redirect_to(settings_profile_path)
      expect(account.reload)
        .to have_attributes(display_name: 'Chara', note: 'Hello', locked: true)
      expect(account.fields.map(&:name)).to eq(['Age'])
    end

    it 'approves waiting follow requests when the account becomes public' do
      account.update!(locked: true)
      request = Fabricate(:follow_request, target_account: account)

      put settings_profile_path, params: { account: { locked: '0' } }

      expect(AuthorizeFollowWorker).to have_enqueued_sidekiq_job(request.account_id, account.id)
    end

    it 'shows the form again when the name is too long' do
      put settings_profile_path, params: { account: { display_name: 'a' * 41 } }

      expect(response).to have_http_status(200)
      expect(response.parsed_body.css('form#edit_profile .error')).to_not be_empty
      expect(account.reload.display_name).to_not eq('a' * 41)
    end
  end

  describe 'PUT /settings/preferences/appearance' do
    it 'saves posting defaults and forces the quote policy of private posts' do
      put settings_preferences_appearance_path, params: { user: { settings_attributes: { default_privacy: 'private', default_quote_policy: 'public', 'web.color_scheme': 'dark' } } }

      expect(response).to redirect_to(settings_preferences_appearance_path)
      settings = user.reload.settings
      expect([settings[:default_privacy], settings[:default_quote_policy], settings['web.color_scheme']])
        .to eq(%w(private nobody dark))
    end
  end

  describe 'POST /filters with a word' do
    it 'collapses posts with the word behind a warning everywhere' do
      post filters_path, params: { word: ' 스포일러 ' }

      expect(response).to redirect_to(filters_path)
      filter = account.custom_filters.sole
      expect(filter)
        .to have_attributes(title: '스포일러', context: CustomFilter::VALID_CONTEXTS, expires_at: nil)
        .and be_warn_action
      expect(filter.keywords.sole).to have_attributes(keyword: '스포일러', whole_word: false)

      get filters_path
      expect(response.parsed_body.css('.settings-rows__item strong').text).to eq('스포일러')
    end

    it 'rejects empty and too long words' do
      ['  ', 'a' * 257].each do |word|
        expect { post filters_path, params: { word: } }.to_not change(CustomFilter, :count)
        expect(flash[:alert]).to be_present
      end
    end
  end

  describe 'blocked accounts' do
    let(:blocked) { Fabricate(:account, username: 'blocked') }
    let(:stranger) { Fabricate(:account, username: 'stranger') }

    before { account.block!(blocked) }

    it 'lists and unblocks accounts' do
      get settings_blocks_path
      expect(response.body).to include('@blocked')
      expect(response.parsed_body.css('.settings-rows form').pluck('action')).to eq([settings_block_path(blocked.id)])
      expect(response.body).to_not include('@stranger')

      delete settings_block_path(blocked.id)
      expect(response).to redirect_to(settings_blocks_path)
      expect(account.reload).to_not be_blocking(blocked)
    end

    it 'does not touch blocks of other accounts' do
      stranger.block!(account)

      delete settings_block_path(stranger.id)

      expect(response).to have_http_status(404)
      expect(stranger).to be_blocking(account)
    end
  end

  describe 'PUT /settings/preferences/notifications' do
    it 'saves the policy for strangers and ignores unknown values and attributes' do
      put settings_preferences_notifications_path, params: { notification_policy: { for_not_following: 'filter', for_new_accounts: 'drop', for_not_followers: 'nonsense', for_private_mentions: 'drop' } }

      expect(response).to redirect_to(settings_preferences_notifications_path)
      expect(account.reload.notification_policy)
        .to have_attributes(for_not_following: 'filter', for_new_accounts: 'drop', for_not_followers: 'accept', for_private_mentions: 'filter')
    end

    it 'shows admin e-mail settings only to people with the permission' do
      get settings_preferences_notifications_path
      expect(response.body).to_not include('notification_emails.report')

      sign_in Fabricate(:owner_user)
      get settings_preferences_notifications_path
      expect(response.body).to include('notification_emails.report')
    end

    context 'when the user is the owner' do
      let(:user) { Fabricate(:owner_user) }

      it 'saves e-mail settings and the policy together' do
        put settings_preferences_notifications_path, params: { notification_policy: { for_not_following: 'drop' }, user: { settings_attributes: { 'notification_emails.report': '0' } } }

        expect(user.reload.settings['notification_emails.report']).to be(false)
        expect(account.reload.notification_policy.for_not_following).to eq('drop')
      end
    end
  end
end
