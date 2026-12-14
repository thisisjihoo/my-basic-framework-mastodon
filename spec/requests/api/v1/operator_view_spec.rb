# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 운영 계정(소유자 역할)은 팔로우 없이 모든 공개 범위의 글을 본다.
RSpec.describe 'Operator view' do
  let(:owner_role) { Fabricate(:user_role, name: 'Owner', permissions: UserRole::FLAGS[:administrator], position: 1000) }
  let(:admin_role) { Fabricate(:user_role, name: 'Admin', permissions: UserRole::FLAGS[:manage_users], position: 100) }

  let(:operator) { Fabricate(:user, role: owner_role) }
  let(:admin)    { Fabricate(:user, role: admin_role) }
  let(:member)   { Fabricate(:user) }
  let(:author)   { Fabricate(:account, username: 'author') }
  let(:friend)   { Fabricate(:account, username: 'friend') }

  let(:scopes) { 'read:statuses' }
  let!(:public_status)   { Fabricate(:status, id: 1001, account: author, visibility: :public, text: '공개') }
  let!(:private_status)  { Fabricate(:status, id: 1002, account: author, visibility: :private, text: '팔로워 전용') }
  let!(:direct_status)   { Fabricate(:status, id: 1003, account: author, visibility: :direct, text: '@friend 다이렉트') }
  let!(:unlisted_status) { Fabricate(:status, id: 1004, account: author, visibility: :unlisted, text: '미등록') }

  def headers_for(user)
    token = Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes)
    { 'Authorization' => "Bearer #{token.token}" }
  end

  def ids(response_body)
    response_body.pluck(:id).map(&:to_i)
  end

  before { Fabricate(:mention, account: friend, status: direct_status) }

  describe 'GET /api/v1/statuses/:id' do
    it '운영 계정은 팔로우하지 않은 사람의 팔로워 전용·다이렉트 글을 본다' do
      [private_status, direct_status].each do |status|
        get "/api/v1/statuses/#{status.id}", headers: headers_for(operator)
        expect(response).to have_http_status(200)
      end
    end

    it '관리자 역할과 일반 계정은 볼 수 없다(공식과 같음)' do
      [admin, member].each do |user|
        [private_status, direct_status].each do |status|
          get "/api/v1/statuses/#{status.id}", headers: headers_for(user)
          expect(response).to have_http_status(404)
        end
      end
    end
  end

  describe 'GET /api/v1/statuses/:id/context' do
    let!(:private_reply) { Fabricate(:status, id: 1010, account: friend, thread: public_status, visibility: :private, text: '비공개 답글') }

    it '운영 계정은 스레드의 팔로워 전용 답글도 본다' do
      get "/api/v1/statuses/#{public_status.id}/context", headers: headers_for(operator)

      expect(response).to have_http_status(200)
      expect(response.parsed_body[:descendants].pluck(:id)).to include(private_reply.id.to_s)
    end

    it '일반 계정에게는 보이지 않는다' do
      get "/api/v1/statuses/#{public_status.id}/context", headers: headers_for(member)

      expect(response.parsed_body[:descendants].pluck(:id)).to_not include(private_reply.id.to_s)
    end
  end

  describe 'GET /api/v1/accounts/:id/statuses' do
    it '운영 계정은 프로필에서 팔로워 전용 글까지 본다(다이렉트는 exclude_direct를 따른다)' do
      get "/api/v1/accounts/#{author.id}/statuses", headers: headers_for(operator), params: { exclude_direct: true }

      expect(ids(response.parsed_body)).to eq [unlisted_status.id, private_status.id, public_status.id]
    end

    it '일반 계정은 공개 글만 본다' do
      get "/api/v1/accounts/#{author.id}/statuses", headers: headers_for(member), params: { exclude_direct: true }

      expect(ids(response.parsed_body)).to eq [unlisted_status.id, public_status.id]
    end
  end

  describe 'GET /api/v1/timelines/home' do
    let!(:mention_reply) { Fabricate(:status, id: 1005, account: friend, thread: public_status, visibility: :private, text: '@author 답글') }

    before do
      Fabricate(:mention, account: author, status: mention_reply)
      # 다른 서버의 글은 운영 계정 홈에 넣지 않는다.
      Fabricate(:status, id: 1006, account: Fabricate(:account, domain: 'example.com'), visibility: :public, uri: 'https://example.com/1')
    end

    it '운영 계정의 홈은 팔로우 없이 모든 로컬 글을 최신순으로 보여 준다' do
      get '/api/v1/timelines/home', headers: headers_for(operator)

      expect(response).to have_http_status(200)
      expect(ids(response.parsed_body)).to eq [mention_reply.id, unlisted_status.id, direct_status.id, private_status.id, public_status.id]
    end

    it '페이지를 넘길 수 있다' do
      get '/api/v1/timelines/home', headers: headers_for(operator), params: { limit: 2 }
      expect(ids(response.parsed_body)).to eq [mention_reply.id, unlisted_status.id]

      get '/api/v1/timelines/home', headers: headers_for(operator), params: { limit: 2, max_id: unlisted_status.id }
      expect(ids(response.parsed_body)).to eq [direct_status.id, private_status.id]

      get '/api/v1/timelines/home', headers: headers_for(operator), params: { limit: 2, min_id: private_status.id }
      expect(ids(response.parsed_body)).to eq [unlisted_status.id, direct_status.id]
    end

    it '퍼블릭 탭은 같은 범위에서 멘션 없는 글만 보여 준다' do
      get '/api/v1/timelines/home', headers: headers_for(operator), params: { exclude_mentions: true }

      expect(ids(response.parsed_body)).to eq [unlisted_status.id, private_status.id, public_status.id]
    end

    it '차단·뮤트한 계정의 글은 뺀다' do
      operator.account.mute!(friend)
      operator.account.block!(author)

      get '/api/v1/timelines/home', headers: headers_for(operator)

      expect(response.parsed_body).to be_empty
    end

    it '일반 계정의 홈은 그대로 팔로우한 사람의 글만 보여 준다' do
      get '/api/v1/timelines/home', headers: headers_for(member)

      expect(response.parsed_body).to be_empty
    end
  end
end
