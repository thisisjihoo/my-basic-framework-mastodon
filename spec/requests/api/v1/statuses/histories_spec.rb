# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 수정 기록은 운영 계정(소유자 역할)만 볼 수 있다. 글쓴이와 다른 사람에게는 404.
RSpec.describe 'API V1 Statuses Histories' do
  let(:owner_role) { Fabricate(:user_role, name: 'Owner', permissions: UserRole::FLAGS[:administrator], position: 1000) }
  let(:admin_role) { Fabricate(:user_role, name: 'Admin', permissions: UserRole::FLAGS[:manage_users], position: 100) }

  let(:operator) { Fabricate(:user, role: owner_role) }
  let(:author)   { Fabricate(:user) }
  let(:scopes)   { 'read:statuses' }

  let(:status) { Fabricate(:status, account: author.account, visibility: :public, text: '고친 글') }

  before do
    Fabricate(:status_edit, status: status, account: author.account, text: '처음 글')
  end

  def headers_for(user)
    token = Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes)
    { 'Authorization' => "Bearer #{token.token}" }
  end

  describe 'GET /api/v1/statuses/:status_id/history' do
    it 'returns the edit history to the operator' do
      get "/api/v1/statuses/#{status.id}/history", headers: headers_for(operator)

      expect(response).to have_http_status(200)
      expect(response.content_type)
        .to start_with('application/json')
      expect(response.parsed_body.pluck(:content)).to include('<p>처음 글</p>')
    end

    it 'returns the edit history of a private post to the operator' do
      status.update!(visibility: :private)

      get "/api/v1/statuses/#{status.id}/history", headers: headers_for(operator)

      expect(response).to have_http_status(200)
    end

    it 'hides the history from the author' do
      get "/api/v1/statuses/#{status.id}/history", headers: headers_for(author)

      expect(response).to have_http_status(404)
    end

    it 'hides the history from another member' do
      get "/api/v1/statuses/#{status.id}/history", headers: headers_for(Fabricate(:user))

      expect(response).to have_http_status(404)
    end

    it 'hides the history from an admin who is not the operator' do
      get "/api/v1/statuses/#{status.id}/history", headers: headers_for(Fabricate(:user, role: admin_role))

      expect(response).to have_http_status(404)
    end

    it 'hides the history from anonymous visitors' do
      get "/api/v1/statuses/#{status.id}/history"

      expect(response).to have_http_status(404)
    end
  end
end
