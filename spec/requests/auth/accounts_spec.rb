# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Auth Accounts' do
  let(:password) { 'password-for-tests' }
  let(:alice) { Fabricate(:user, password: password) }
  let(:bob) { Fabricate(:user, password: password) }
  let(:stranger) { Fabricate(:user, password: password) }

  def log_in(user)
    post user_session_path, params: { user: { email: user.email, password: password } }
  end

  def accounts
    get auth_accounts_path, headers: { 'Accept' => 'application/json' }
    response.parsed_body[:accounts].pluck(:id)
  end

  # 지금 로그인된 계정. 로그인하지 않았으면 nil
  def current_user_id
    get edit_user_registration_path
    response.redirect? ? nil : controller.current_user.id
  end

  def id_of(user)
    user.account_id.to_s
  end

  def add_bob_to_alice
    log_in(alice)
    post auth_accounts_path
    log_in(bob)
  end

  describe 'adding an account' do
    it 'keeps the first account and asks to log in', :aggregate_failures do
      log_in(alice)

      expect { post auth_accounts_path }
        .to_not change(SessionActivation, :count)
      expect(response).to redirect_to(new_user_session_path)
      expect(current_user_id).to be_nil

      get new_user_session_path
      expect(response.body).to include("@#{alice.account.username}")

      log_in(bob)
      expect(current_user_id).to eq bob.id
      expect(accounts).to eq [id_of(alice), id_of(bob)]
    end

    it 'stops at the limit' do
      stub_const('BrowserAccountsConcern::MAX_BROWSER_ACCOUNTS', 1)
      log_in(alice)
      post auth_accounts_path

      expect(current_user_id).to eq alice.id
    end

    it 'shows each account once and drops the older session' do
      add_bob_to_alice
      post auth_accounts_path
      log_in(alice)

      expect(accounts).to contain_exactly(id_of(alice), id_of(bob))

      put auth_account_path(id_of(bob))
      expect(alice.session_activations.count).to eq 1
    end
  end

  describe 'switching' do
    it 'moves between accounts without a password', :aggregate_failures do
      add_bob_to_alice

      put auth_account_path(id_of(alice)), headers: { 'Accept' => 'application/json' }
      expect(response.parsed_body[:redirect_to]).to eq root_path
      expect(current_user_id).to eq alice.id
      expect(accounts).to eq [id_of(alice), id_of(bob)]

      put auth_account_path(id_of(bob))
      expect(current_user_id).to eq bob.id
    end

    it 'does not carry over a passed password challenge' do
      add_bob_to_alice
      post auth_challenge_path, params: { form_challenge: { current_password: password, return_to: '/' } }
      expect(session[:challenge_passed_at]).to be_present

      put auth_account_path(id_of(alice))
      expect(session[:challenge_passed_at]).to be_nil
    end

    it 'never opens an account that is not logged in on this browser', :aggregate_failures do
      other_browser_session = Fabricate(:session_activation, user: stranger)
      log_in(alice)

      [id_of(stranger), stranger.id, other_browser_session.id, other_browser_session.session_id].each do |id|
        put auth_account_path(id)
        expect(response).to have_http_status(404)
      end
      expect(current_user_id).to eq alice.id
      expect(accounts).to eq [id_of(alice)]
    end

    it 'ignores a forged cookie' do
      other_browser_session = Fabricate(:session_activation, user: stranger)
      log_in(alice)
      cookies[:_community_accounts] = [other_browser_session.session_id].to_json

      expect(accounts).to eq [id_of(alice)]
      put auth_account_path(id_of(stranger))
      expect(response).to have_http_status(404)
    end

    it 'cannot return to an account whose password was changed' do
      add_bob_to_alice
      alice.change_password!('another-password')

      put auth_account_path(id_of(alice))
      expect(response).to have_http_status(404)
      expect(current_user_id).to eq bob.id
    end

    it 'lets a disabled account move to another one' do
      add_bob_to_alice
      bob.disable!

      put auth_account_path(id_of(alice))
      expect(current_user_id).to eq alice.id
    end
  end

  describe 'removing an account' do
    it 'ends only that session', :aggregate_failures do
      add_bob_to_alice

      expect { delete auth_account_path(id_of(alice)) }
        .to change(alice.session_activations, :count).to(0)
      expect(current_user_id).to eq bob.id
      expect(accounts).to eq [id_of(bob)]

      put auth_account_path(id_of(alice))
      expect(response).to have_http_status(404)
    end

    it 'does not touch sessions of other browsers' do
      other_browser_session = Fabricate(:session_activation, user: stranger)
      log_in(alice)

      delete auth_account_path(id_of(stranger))
      expect(response).to have_http_status(404)
      expect(SessionActivation.exists?(other_browser_session.id)).to be true
    end
  end

  describe 'logging out' do
    it 'keeps the other accounts', :aggregate_failures do
      add_bob_to_alice
      delete destroy_user_session_path

      expect(current_user_id).to be_nil
      expect(bob.session_activations).to be_empty
      expect(accounts).to eq [id_of(alice)]
    end

    it 'does not leave an older session of the same account behind' do
      log_in(alice)
      post auth_accounts_path
      log_in(alice)
      delete destroy_user_session_path

      expect(alice.session_activations).to be_empty
      expect(accounts).to be_empty
    end

    it 'logs out of every account of this browser only', :aggregate_failures do
      other_browser_session = Fabricate(:session_activation, user: alice)
      add_bob_to_alice
      delete auth_accounts_path

      expect(response).to redirect_to(new_user_session_path)
      expect(current_user_id).to be_nil
      expect(accounts).to be_empty
      expect(SessionActivation.all).to contain_exactly(other_browser_session)
    end
  end

  describe 'cross-site requests' do
    around do |example|
      original = ActionController::Base.allow_forgery_protection
      ActionController::Base.allow_forgery_protection = true
      example.run
      ActionController::Base.allow_forgery_protection = original
    end

    it 'rejects them' do
      put auth_account_path(1)

      expect(response).to have_http_status(422)
    end
  end

  it 'renders the page opened from the settings' do
    add_bob_to_alice
    get auth_accounts_path

    expect(response).to have_http_status(200)
    expect(response.body).to include("@#{alice.account.username}", "@#{bob.account.username}")
  end
end
