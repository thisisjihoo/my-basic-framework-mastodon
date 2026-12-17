# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Admin::DomainAllows' do
  let(:user) { Fabricate(:admin_user) }
  let(:domain) { 'host.example' }

  before do
    Fabricate :account, domain: domain
    Instance.refresh
    sign_in user
  end

  around do |example|
    original = Rails.configuration.x.mastodon.limited_federation_mode
    Rails.configuration.x.mastodon.limited_federation_mode = true

    example.run

    Rails.configuration.x.mastodon.limited_federation_mode = original
  end

  # 커뮤 서버: 연합하지 않으므로 허용 목록 관리 화면은 주소로 들어와도 404다(CommunityFederationGuard).
  describe 'Managing domain allows' do
    it 'is not available' do
      visit new_admin_domain_allow_path

      expect(page)
        .to have_http_status(404)
        .and have_no_button(I18n.t('admin.domain_allows.add_new'))
    end

    it 'cannot save or delete a record' do
      domain_allow = Fabricate(:domain_allow)

      expect { page.driver.submit :post, admin_domain_allows_path, { domain_allow: { domain: domain } } }
        .to_not change(DomainAllow, :count)
      expect(page)
        .to have_http_status(404)

      expect { page.driver.submit :delete, admin_domain_allow_path(domain_allow), {} }
        .to_not change(DomainAllow, :count)
      expect(page)
        .to have_http_status(404)
    end
  end
end
