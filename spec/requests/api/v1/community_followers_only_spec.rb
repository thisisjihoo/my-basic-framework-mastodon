# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 모든 글은 팔로워 전용이고, 팔로워 전용 글도 부스트할 수 있다(2026-12-18 결정).
# 부스트는 원래 글을 볼 수 있는 사람에게만 보여야 한다.
RSpec.describe 'Followers-only posts and boosts' do
  let(:alice) { Fabricate(:user) } # 글쓴이
  let(:bob) { Fabricate(:user) }   # alice를 팔로우하고 부스트하는 사람
  let(:carol) { Fabricate(:user) } # bob만 팔로우(alice는 팔로우하지 않음)
  let(:dave) { Fabricate(:user) }  # alice와 bob을 모두 팔로우

  def headers_for(user)
    { 'Authorization' => "Bearer #{Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read write').token}" }
  end

  def post_status(user, params)
    post '/api/v1/statuses', headers: headers_for(user), params: params
    response
  end

  describe 'posting' do
    it 'turns public and unlisted posts into followers-only posts, even from apps', :aggregate_failures do
      expect(post_status(alice, status: '공개로 보냄', visibility: 'public').parsed_body[:visibility]).to eq 'private'
      expect(post_status(alice, status: '조용한 공개로 보냄', visibility: 'unlisted').parsed_body[:visibility]).to eq 'private'
      expect(post_status(alice, status: '고르지 않음').parsed_body[:visibility]).to eq 'private'
    end

    it 'keeps direct messages as they are' do
      expect(post_status(alice, status: "@#{bob.account.username} 안녕", visibility: 'direct').parsed_body[:visibility]).to eq 'direct'
    end

    it 'turns scheduled posts into followers-only posts when they are published' do
      post_status(alice, status: '예약', visibility: 'public', scheduled_at: 10.minutes.from_now.iso8601)
      scheduled = ScheduledStatus.find(response.parsed_body[:id])
      scheduled.update_column(:scheduled_at, 1.minute.ago)

      expect { PublishScheduledStatusWorker.new.perform(scheduled.id) }.to change(Status, :count).by(1)
      expect(Status.last.visibility).to eq 'private'
    end
  end

  describe 'boosting' do
    # 화면·앱처럼 API로 올린다(글쓴이의 기본 인용 허용 설정이 들어가도록).
    let(:original) { Status.find(post_status(alice, status: '팔로워 전용 글').parsed_body[:id]) }

    before do
      bob.account.follow!(alice.account)
      carol.account.follow!(bob.account)
      dave.account.follow!(alice.account)
      dave.account.follow!(bob.account)
    end

    def boost!
      post "/api/v1/statuses/#{original.id}/reblog", headers: headers_for(bob)
      expect(response).to have_http_status(200)
      Status.find(response.parsed_body[:id])
    end

    it 'lets a follower boost a followers-only post, and the boost stays followers-only', :aggregate_failures do
      reblog = boost!

      expect(reblog.reblog_of_id).to eq original.id
      expect(reblog.visibility).to eq 'private'
    end

    it 'does not let people who cannot see the post boost it' do
      post "/api/v1/statuses/#{original.id}/reblog", headers: headers_for(carol)
      expect(response).to have_http_status(404)
    end

    it 'does not let anyone boost direct messages' do
      dm = PostStatusService.new.call(alice.account, text: "@#{bob.account.username} 비밀", visibility: 'direct')
      post "/api/v1/statuses/#{dm.id}/reblog", headers: headers_for(bob)
      expect(response).to have_http_status(403)
    end

    it 'puts the boost only in the home feeds of people who can see the original', :aggregate_failures do
      reblog = boost!

      expect(FeedManager.instance.filter?(:home, reblog, carol.account)).to be true
      expect(FeedManager.instance.filter?(:home, reblog, dave.account)).to be false
    end

    it 'hides the boost from people who cannot see the original on the status page and the profile', :aggregate_failures do
      reblog = boost!

      get "/api/v1/statuses/#{reblog.id}", headers: headers_for(carol)
      expect(response).to have_http_status(404)
      get "/api/v1/accounts/#{bob.account_id}/statuses", headers: headers_for(carol)
      expect(response.parsed_body.pluck(:id)).to_not include(reblog.id.to_s)

      get "/api/v1/statuses/#{reblog.id}", headers: headers_for(dave)
      expect(response).to have_http_status(200)
      get "/api/v1/accounts/#{bob.account_id}/statuses", headers: headers_for(dave)
      expect(response.parsed_body.pluck(:id)).to include(reblog.id.to_s)
    end

    it 'lets people who can see a followers-only post quote it, and hides the quoted post from others', :aggregate_failures do
      quoting = post_status(dave, status: '이것 보세요', quoted_status_id: original.id)
      expect(quoting).to have_http_status(200)
      expect(quoting.parsed_body.dig(:quote, :state)).to eq 'accepted'
      quote_id = quoting.parsed_body[:id]

      # 인용된 글쓴이(alice)는 공식처럼 조용한 멘션으로 인용 글을 본다
      get "/api/v1/statuses/#{quote_id}", headers: headers_for(alice)
      expect(response.parsed_body.dig(:quote, :quoted_status, :id)).to eq original.id.to_s

      carol.account.follow!(dave.account)
      get "/api/v1/statuses/#{quote_id}", headers: headers_for(carol)
      expect(response).to have_http_status(200)
      expect(response.parsed_body.dig(:quote, :quoted_status)).to be_nil
      expect(response.body).to_not include('팔로워 전용 글')
    end

    it 'does not let people who cannot see a followers-only post quote it' do
      expect(post_status(carol, status: '인용', quoted_status_id: original.id)).to have_http_status(404)
    end

    it 'drops the boost from the home feed once the reader unfollows the original author' do
      reblog = boost!
      dave.update!(current_sign_in_at: Time.now.utc)
      expect(FeedManager.instance.push_to_home(dave.account, reblog)).to be true
      dave.account.unfollow!(alice.account)

      expect(HomeFeed.new(dave.account).get(20).map(&:id)).to_not include(reblog.id)
    end

    it 'keeps filling the home page past hidden boosts so scrolling does not stop', :aggregate_failures do
      dave.update!(current_sign_in_at: Time.now.utc)
      # Redis 점수는 실수라 같은 순간에 만든 글은 순서가 섞인다. 실제처럼 시간을 띄워 ID를 정한다.
      id_at = ->(seconds_ago) { Mastodon::Snowflake.id_at(seconds_ago.seconds.ago) }
      older = Fabricate(:status, id: id_at.call(10), account: bob.account, visibility: :private, text: '더 오래된 글')
      FeedManager.instance.push_to_home(dave.account, older)
      reblogs = [5, 4, 3].map do |seconds_ago|
        original = Fabricate(:status, id: id_at.call(seconds_ago + 1), account: alice.account, visibility: :private)
        reblog = Fabricate(:status, id: id_at.call(seconds_ago), account: bob.account, reblog: original, visibility: :private)
        FeedManager.instance.push_to_home(dave.account, reblog)
        reblog
      end
      dave.account.unfollow!(alice.account)

      page = HomeFeed.new(dave.account).get(2)
      expect(page.map(&:id)).to include(older.id)
      expect(page.map(&:id)).to_not include(*reblogs.map(&:id))
    end

    context 'when a moderator with the view-all permission is blocked by the original author' do
      let(:moderator) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:view_all_content])) }

      before { alice.account.block!(moderator.account) }

      it 'hides the boost of that author\'s post on the status page and the profile', :aggregate_failures do
        reblog = boost!

        get "/api/v1/statuses/#{reblog.id}", headers: headers_for(moderator)
        expect(response).to have_http_status(404)

        get "/api/v1/accounts/#{bob.account.id}/statuses", headers: headers_for(moderator)
        expect(response.parsed_body.pluck(:id)).to_not include(reblog.id.to_s)
      end
    end
  end
end
