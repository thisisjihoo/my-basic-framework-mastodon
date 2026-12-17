# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 운영 화면(초대하기, 서버원 관리, 역할)
RSpec.describe 'Community operator screens' do
  let(:viewer_role) { Fabricate(:user_role, name: 'Viewer', position: 5, permissions: UserRole::FLAGS[:view_all_content]) }
  let(:plain_role) { Fabricate(:user_role, name: 'Plain', position: 4, permissions: UserRole::FLAGS[:manage_reports]) }
  let(:owner) { Fabricate(:owner_user) }
  let!(:member) { Fabricate(:user) }

  before do
    viewer_role
    plain_role
  end

  def menu_links
    response.parsed_body.css('.settings-menu a').pluck('href')
  end

  def role_options(user)
    response.parsed_body.css("#member_role_select_#{user.account_id} option").map(&:text)
  end

  describe 'the menu' do
    it 'shows members and roles only to people with the permission' do
      sign_in owner
      get settings_profile_path
      expect(menu_links).to include(admin_accounts_path(origin: 'local'), admin_roles_path)
      expect(menu_links).to_not include(admin_invites_path)

      sign_in member
      get settings_profile_path
      expect(menu_links).to_not include(admin_accounts_path(origin: 'local'), admin_roles_path)
    end
  end

  describe 'the member list' do
    it 'lets the owner pick any role except the owner role, but not for themselves' do
      sign_in owner
      get admin_accounts_path(origin: 'local')

      expect(role_options(member)).to include('Viewer', 'Plain').and not_include('Owner', I18n.t('community_settings.roles.owner'))
      expect(role_options(owner)).to be_empty
    end

    it 'changes the role and returns to the list' do
      sign_in owner
      put admin_user_role_path(member), params: { from: 'members', user: { role_id: viewer_role.id } }, headers: { 'Referer' => admin_accounts_url(origin: 'local', page: 1) }

      expect(response).to redirect_to(admin_accounts_url(origin: 'local', page: 1))
      expect(member.reload.role).to eq(viewer_role)

      put admin_user_role_path(member), params: { from: 'members', user: { role_id: '' } }, headers: { 'Referer' => 'https://evil.example/' }

      expect(response).to redirect_to(admin_accounts_path(origin: 'local'))
      expect(member.reload.role_id).to be_nil
    end

    it 'filters members without a role' do
      member.update!(role: plain_role)
      other = Fabricate(:user)
      sign_in owner

      get admin_accounts_path(origin: 'local', role_ids: 'none')

      expect(response.body).to include("@#{other.account.username}")
      expect(response.parsed_body.css('.settings-members__person').text).to_not include(member.account.username)
    end

    context 'when the manager does not have the view permission' do
      let(:manager) { Fabricate(:user, role: Fabricate(:user_role, position: 50, permissions: UserRole::FLAGS[:manage_users] | UserRole::FLAGS[:manage_roles])) }

      it 'neither offers nor accepts a role with the view permission' do
        sign_in manager
        get admin_accounts_path(origin: 'local')
        expect(role_options(member)).to include('Plain').and not_include('Viewer')

        put admin_user_role_path(member), params: { from: 'members', user: { role_id: viewer_role.id } }
        expect(member.reload.role_id).to be_nil
      end
    end

    it 'does not offer roles to people who may only manage users' do
      sign_in Fabricate(:user, role: Fabricate(:user_role, position: 50, permissions: UserRole::FLAGS[:manage_users]))
      get admin_accounts_path(origin: 'local')

      expect(response).to have_http_status(200)
      expect(response.parsed_body.css('.settings-members select, form[id^=member_role_]')).to be_empty
    end
  end

  describe 'the roles' do
    it 'locks the owner role in the list' do
      sign_in owner
      get admin_roles_path

      links = response.parsed_body.css('.settings-roles__item').pluck('href').compact
      expect(links).to include(edit_admin_role_path(viewer_role)).and not_include(edit_admin_role_path(owner.role))
    end

    it 'keeps permissions that are not on the screen' do
      role = Fabricate(:user_role, position: 3, permissions: UserRole::FLAGS[:view_feeds] | UserRole::FLAGS[:manage_reports])
      sign_in owner
      get edit_admin_role_path(role)

      form = response.parsed_body.at_css('form.simple_form')
      expect(form.css('input[type=checkbox]').pluck('value')).to_not include('administrator', 'invite_users', 'view_feeds')

      keys = form.css('input[name="user_role[permissions_as_keys][]"]').select { |input| input['type'] == 'hidden' || input.key?('checked') }.pluck('value')
      put admin_role_path(role), params: { user_role: { name: role.name, permissions_as_keys: keys } }

      expect(role.reload.permissions_as_keys).to contain_exactly('view_feeds', 'manage_reports')
    end
  end

  describe 'the invites' do
    it 'shows active and expired links' do
      active = Fabricate(:invite, user: owner, max_uses: 5, expires_at: nil)
      expired = Fabricate(:invite, user: owner, expires_at: 1.day.ago)
      sign_in owner
      get invites_path

      expect(response.parsed_body.at_css("#invite_#{active.id}").text.squish).to include('0 / 5', I18n.t('invites.delete'))
      expect(response.parsed_body.at_css("#invite_#{expired.id}").text).to include(I18n.t('invites.expired')).and not_include(I18n.t('invites.delete'))
    end
  end
end
