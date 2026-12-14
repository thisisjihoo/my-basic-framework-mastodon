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

    it '퍼블릭 탭은 최근 글이 모두 답글이어도 더 오래된 멘션 없는 글까지 넘길 수 있다' do
      stub_const('HomeFeed::UNMENTIONED_BATCH_SIZE', 1)
      stub_const('HomeFeed::UNMENTIONED_MAX_BATCHES', 1)
      3.times { |i| Fabricate(:status, id: 1100 + i, account: friend, thread: public_status, text: '답글') }

      get '/api/v1/timelines/home', headers: headers_for(operator), params: { exclude_mentions: true, limit: 1 }

      expect(ids(response.parsed_body)).to eq [unlisted_status.id]
    end

    it '정지된 계정의 글과 그 글의 부스트는 뺀다' do
      Fabricate(:status, id: 1200, account: friend, reblog: public_status)
      author.suspend!

      get '/api/v1/timelines/home', headers: headers_for(operator)

      expect(ids(response.parsed_body)).to eq [mention_reply.id]
    end

    it '누군가를 뮤트해도 다른 사람의 일반 글은 그대로 보인다' do
      operator.account.mute!(Fabricate(:account, username: 'stranger'))

      get '/api/v1/timelines/home', headers: headers_for(operator)

      expect(ids(response.parsed_body)).to eq [mention_reply.id, unlisted_status.id, direct_status.id, private_status.id, public_status.id]
    end

    it '차단·뮤트한 계정의 글은 뺀다' do
      operator.account.mute!(friend)
      operator.account.block!(author)

      get '/api/v1/timelines/home', headers: headers_for(operator)

      expect(response.parsed_body).to be_empty
    end

    context 'with boosts' do
      let(:booster)       { Fabricate(:account, username: 'booster') }
      let(:other_booster) { Fabricate(:account, username: 'other_booster') }

      it '원글이 바로 앞 80개 안에 있으면 부스트를 다시 보여 주지 않는다(공식 홈과 같음)' do
        Fabricate(:status, id: 2001, account: booster, reblog: public_status)

        get '/api/v1/timelines/home', headers: headers_for(operator)

        expect(ids(response.parsed_body)).to_not include(2001)
        expect(ids(response.parsed_body)).to include(public_status.id)
      end

      it '같은 글의 두 번째 부스트도 보여 주지 않는다' do
        old_original = Fabricate(:status, id: 900, account: author, visibility: :public)
        Fabricate.times(FeedManager::REBLOG_FALLOFF, :status, account: friend, visibility: :public)
        first_boost = Fabricate(:status, account: booster, reblog: old_original)
        second_boost = Fabricate(:status, account: other_booster, reblog: old_original)

        get '/api/v1/timelines/home', headers: headers_for(operator), params: { limit: 5 }

        expect(ids(response.parsed_body)).to include(first_boost.id)
        expect(ids(response.parsed_body)).to_not include(second_boost.id)
        expect(response.parsed_body.size).to eq 5
      end

      it '부스트 묶기를 끈 운영 계정에게는 모두 보여 준다' do
        operator.settings['aggregate_reblogs'] = false
        operator.save!
        Fabricate(:status, id: 2001, account: booster, reblog: public_status)

        get '/api/v1/timelines/home', headers: headers_for(operator)

        expect(ids(response.parsed_body)).to include(2001)
      end

      it '뮤트한 사람의 글을 부스트한 것은 뺀다' do
        operator.account.mute!(author)
        Fabricate(:status, id: 2001, account: booster, reblog: public_status)

        get '/api/v1/timelines/home', headers: headers_for(operator)

        expect(ids(response.parsed_body)).to_not include(2001)
      end
    end

    it '일반 계정의 홈은 그대로 팔로우한 사람의 글만 보여 준다' do
      get '/api/v1/timelines/home', headers: headers_for(member)

      expect(response.parsed_body).to be_empty
    end
  end

  # 커뮤 서버: 소유자가 역할에 view_all_content 권한을 주면 그 역할의 사람도 똑같이 본다.
  describe 'delegated view_all_content role' do
    let(:viewer_role) { Fabricate(:user_role, name: 'Viewer', permissions: UserRole::FLAGS[:view_all_content], position: 50) }
    let(:viewer)      { Fabricate(:user, role: viewer_role) }

    it '팔로우하지 않은 사람의 팔로워 전용·다이렉트 글을 본다' do
      [private_status, direct_status].each do |status|
        get "/api/v1/statuses/#{status.id}", headers: headers_for(viewer)
        expect(response).to have_http_status(200)
      end
    end

    it '프로필에서 팔로워 전용 글까지 본다' do
      get "/api/v1/accounts/#{author.id}/statuses", params: { exclude_direct: true }, headers: headers_for(viewer)

      expect(ids(response.parsed_body)).to include(private_status.id, public_status.id)
    end

    it '홈에서 팔로우 없이 모든 로컬 글을 본다' do
      get '/api/v1/timelines/home', headers: headers_for(viewer)

      expect(ids(response.parsed_body)).to eq [unlisted_status.id, direct_status.id, private_status.id, public_status.id]
    end

    it '퍼블릭 탭도 최근 글이 모두 답글이어도 오래된 멘션 없는 글까지 넘길 수 있다' do
      stub_const('HomeFeed::UNMENTIONED_BATCH_SIZE', 1)
      stub_const('HomeFeed::UNMENTIONED_MAX_BATCHES', 1)
      3.times { |i| Fabricate(:status, id: 1300 + i, account: friend, thread: public_status, text: '답글') }

      get '/api/v1/timelines/home', headers: headers_for(viewer), params: { exclude_mentions: true, limit: 1 }

      expect(ids(response.parsed_body)).to eq [unlisted_status.id]
    end

    it '역할에서 권한을 빼면 다시 볼 수 없다' do
      viewer_role.update!(permissions: UserRole::FLAGS[:manage_reports])

      get "/api/v1/statuses/#{direct_status.id}", headers: headers_for(viewer)
      expect(response).to have_http_status(404)
    end

    it '수정 기록은 볼 수 없다(소유자만)' do
      get "/api/v1/statuses/#{private_status.id}/history", headers: headers_for(viewer)

      expect(response).to have_http_status(404)
    end
  end

  # 커뮤 서버: 열람 권한자는 반응도 할 수 있고, 글쓴이의 차단은 소유자만 무시한다(2026-12-14 결정).
  describe 'interactions and blocks' do
    let(:scopes)      { 'read:statuses write:statuses write:favourites write:bookmarks' }
    let(:viewer_role) { Fabricate(:user_role, name: 'Viewer', permissions: UserRole::FLAGS[:view_all_content], position: 50) }
    let(:viewer)      { Fabricate(:user, role: viewer_role) }

    it '열람 권한으로 보이는 DM·팔로워 전용 글에 마음과 답글을 할 수 있다' do
      [operator, viewer].each do |user|
        post "/api/v1/statuses/#{direct_status.id}/favourite", headers: headers_for(user)
        expect(response).to have_http_status(200)
      end

      post '/api/v1/statuses', headers: headers_for(viewer), params: { status: '답글', in_reply_to_id: private_status.id }
      expect(response).to have_http_status(200)
    end

    it '북마크도 할 수 있다' do
      post "/api/v1/statuses/#{direct_status.id}/bookmark", headers: headers_for(viewer)

      expect(response).to have_http_status(200)
    end

    it '글쓴이가 차단한 권한자는 그 사람의 팔로워 전용·DM 글을 볼 수 없다' do
      author.block!(viewer.account)

      [private_status, direct_status].each do |status|
        get "/api/v1/statuses/#{status.id}", headers: headers_for(viewer)
        expect(response).to have_http_status(404)
      end

      get "/api/v1/accounts/#{author.id}/statuses", headers: headers_for(viewer)
      expect(ids(response.parsed_body)).to be_empty
    end

    it '소유자는 차단당해도 볼 수 있다' do
      author.block!(operator.account)

      get "/api/v1/statuses/#{direct_status.id}", headers: headers_for(operator)
      expect(response).to have_http_status(200)

      get "/api/v1/accounts/#{author.id}/statuses", params: { exclude_direct: true }, headers: headers_for(operator)
      expect(ids(response.parsed_body)).to include(private_status.id)
    end

    it '열람자가 프로필을 볼 때 뮤트한 사람의 글을 부스트한 것은 걸러진다' do
      muted = Fabricate(:account, username: 'muted')
      viewer.account.mute!(muted)
      Fabricate(:status, id: 3001, account: author, reblog: Fabricate(:status, account: muted))

      get "/api/v1/accounts/#{author.id}/statuses", headers: headers_for(viewer)

      expect(ids(response.parsed_body)).to_not include(3001)
    end
  end
end
