# frozen_string_literal: true

require 'rails_helper'

# 이 서버는 다른 마스토돈 서버와 연합하지 않는다(연합 제한 모드, 허용 도메인 없음).
RSpec.describe 'Community federation off' do
  describe 'default configuration' do
    def limited_mode_from_config
      config = YAML.safe_load(ERB.new(Rails.root.join('config', 'mastodon.yml').read).result, aliases: true)
      config['shared']['limited_federation_mode']
    end

    it 'turns limited federation mode on outside of tests when no variable is set' do
      allow(Rails.env).to receive(:test?).and_return(false)

      ClimateControl.modify(LIMITED_FEDERATION_MODE: nil, WHITELIST_MODE: nil) do
        expect(limited_mode_from_config).to be true
      end
    end

    it 'treats an empty variable as not set' do
      allow(Rails.env).to receive(:test?).and_return(false)

      ClimateControl.modify(LIMITED_FEDERATION_MODE: '', WHITELIST_MODE: '') do
        expect(limited_mode_from_config).to be true
      end
    end

    it 'can still be turned off explicitly' do
      allow(Rails.env).to receive(:test?).and_return(false)

      ClimateControl.modify(LIMITED_FEDERATION_MODE: 'false', WHITELIST_MODE: nil) do
        expect(limited_mode_from_config).to be false
      end
    end
  end

  context 'with limited federation mode' do
    before do
      allow(Rails.configuration.x.mastodon).to receive(:limited_federation_mode).and_return(true)
    end

    describe 'admin federation pages' do
      before { sign_in Fabricate(:admin_user) }

      it 'responds with 404 for every federation page', :aggregate_failures do
        [
          admin_instances_path,
          admin_instance_path('remote.example'),
          new_admin_domain_block_path,
          new_admin_domain_allow_path,
          new_admin_export_domain_block_path,
          new_admin_export_domain_allow_path,
          admin_relays_path,
          admin_follow_recommendations_path,
          admin_trends_statuses_path,
          admin_trends_tags_path,
          admin_trends_links_path,
        ].each do |path|
          get path
          expect(response).to have_http_status(404), "expected 404 for #{path}"
        end
      end

      it 'hides federation items from the admin menu' do
        get admin_dashboard_path

        expect(response).to have_http_status(200)
        expect(response.body)
          .to not_include(admin_instances_path)
          .and not_include(admin_relays_path)
          .and not_include(admin_trends_statuses_path)
          .and not_include(admin_trends_tags_path)
      end

      it 'keeps other admin pages' do
        get admin_email_domain_blocks_path

        expect(response).to have_http_status(200)
      end
    end

    describe 'admin federation API' do
      let(:user) { Fabricate(:admin_user) }
      let(:token) { Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'admin:read admin:write') }
      let(:headers) { { 'Authorization' => "Bearer #{token.token}" } }

      it 'responds with 404 and does not add an allowed domain', :aggregate_failures do
        post '/api/v1/admin/domain_allows', params: { domain: 'remote.example' }, headers: headers
        expect(response).to have_http_status(404)
        expect(DomainAllow.count).to eq 0

        get '/api/v1/admin/domain_allows', headers: headers
        expect(response).to have_http_status(404)

        get '/api/v1/admin/domain_blocks', headers: headers
        expect(response).to have_http_status(404)

        get '/api/v1/admin/trends/tags', headers: headers
        expect(response).to have_http_status(404)
      end

      it 'keeps other admin API endpoints' do
        get '/api/v1/admin/accounts', headers: headers

        expect(response).to have_http_status(200)
      end
    end

    describe 'resolving remote addresses' do
      it 'does not fetch a remote url' do
        expect(ResolveURLService.new.call('https://remote.example/@someone/123')).to be_nil
        expect(a_request(:any, /remote\.example/)).to_not have_been_made
      end

      it 'does not look up a remote account' do
        expect(ResolveAccountService.new.call('someone@remote.example')).to be_nil
        expect(a_request(:any, /remote\.example/)).to_not have_been_made
      end

      it 'does not reach out from search' do
        user = Fabricate(:user)
        token = Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read:search')

        get '/api/v2/search', params: { q: '@someone@remote.example', resolve: 'true' }, headers: { 'Authorization' => "Bearer #{token.token}" }
        get '/api/v2/search', params: { q: 'https://remote.example/@someone/123', resolve: 'true' }, headers: { 'Authorization' => "Bearer #{token.token}" }

        expect(response).to have_http_status(200)
        expect(a_request(:any, /remote\.example/)).to_not have_been_made
      end
    end
  end

  context 'without limited federation mode' do
    before { sign_in Fabricate(:admin_user) }

    it 'still serves federation pages' do
      get admin_instances_path

      expect(response).to have_http_status(200)
    end
  end
end
