# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: @그룹을 쓴 글은 그 그룹 사람(과 운영 계정)만 본다.
RSpec.describe 'Community group posts', :inline_jobs do
  let(:operator) { Fabricate(:owner_user) }
  let(:holder) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:manage_community_groups])) }
  let(:viewer) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:view_all_content])) }
  let(:member) { Fabricate(:user, account: Fabricate(:account, username: 'member_one')) }
  let(:other_member) { Fabricate(:user, account: Fabricate(:account, username: 'member_two')) }
  let(:outsider) { Fabricate(:user, account: Fabricate(:account, username: 'outsider')) }
  let(:group) { Fabricate(:community_group, name: '그룹A') }

  before do
    [member, other_member].each { |user| group.add_member!(user.account) }
    [member, other_member, outsider].each { |user| user.account.follow!(holder.account) }
  end

  def headers_for(user)
    { 'Authorization' => "Bearer #{Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read write').token}" }
  end

  def write(user, text, **params)
    post '/api/v1/statuses', headers: headers_for(user), params: { status: text, visibility: 'public', **params }
    expect(response).to have_http_status(200)
    Status.find(response.parsed_body[:id])
  end

  def ids_at(user, path, **params)
    get path, headers: headers_for(user), params: params
    expect(response).to have_http_status(200)
    response.parsed_body.pluck(:id).map(&:to_i)
  end

  def sees?(user, status)
    get "/api/v1/statuses/#{status.id}", headers: headers_for(user)
    response.status == 200
  end

  def notified_statuses(user)
    get '/api/v1/notifications', headers: headers_for(user)
    response.parsed_body.filter_map { |notification| notification.dig(:status, :id)&.to_i }
  end

  describe 'who can see a post' do
    let!(:status) { write(holder, '@그룹A 오늘 모여요') }

    it 'is limited to the group whatever visibility was chosen', :aggregate_failures do
      expect(status).to have_attributes(visibility: 'limited', community_group: group)

      expect([member, other_member, operator, viewer, holder].map { |user| sees?(user, status) }).to all(be true)
      expect(sees?(outsider, status)).to be false
      get "/api/v1/statuses/#{status.id}"
      expect(response).to_not have_http_status(200)
    end

    it 'reaches only members through feeds, profiles and notifications', :aggregate_failures do
      profile = "/api/v1/accounts/#{holder.account_id}/statuses"

      [member, other_member].each do |user|
        expect(ids_at(user, '/api/v1/timelines/home')).to include(status.id)
        expect(ids_at(user, profile)).to include(status.id)
        expect(ids_at(user, '/api/v1/pending_mentions')).to eq [status.id]
        expect(notified_statuses(user)).to eq [status.id]
      end

      expect(ids_at(outsider, '/api/v1/timelines/home')).to_not include(status.id)
      expect(ids_at(outsider, profile)).to_not include(status.id)
      expect(ids_at(outsider, '/api/v1/pending_mentions')).to be_empty
      expect(notified_statuses(outsider)).to be_empty
    end

    it 'is put back when the home feed is rebuilt', :aggregate_failures do
      [member, outsider].each do |user|
        redis.del(FeedManager.instance.key(:home, user.account_id))
        FeedManager.instance.populate_home(user.account)
      end

      expect(ids_at(member, '/api/v1/timelines/home')).to eq [status.id]
      expect(ids_at(outsider, '/api/v1/timelines/home')).to be_empty
    end

    it 'stays out of the unmentioned tabs' do
      expect(ids_at(member, "/api/v1/accounts/#{holder.account_id}/statuses", exclude_mentions: true)).to be_empty
    end

    it 'can be searched by members' do
      expect(status.reload.searchable_by).to contain_exactly(holder.account_id, member.account_id, other_member.account_id)
    end

    it 'cannot be boosted or pinned', :aggregate_failures do
      post "/api/v1/statuses/#{status.id}/reblog", headers: headers_for(member)
      expect(response).to_not have_http_status(200)
      post "/api/v1/statuses/#{status.id}/pin", headers: headers_for(holder)
      expect(response).to have_http_status(422)
    end

    it 'is hidden from a member the author blocks, and shown again afterwards', :aggregate_failures do
      holder.account.block!(member.account)
      expect(sees?(member, status)).to be false

      holder.account.unblock!(member.account)
      expect(sees?(member, status)).to be true
    end
  end

  describe 'names and number of members' do
    let!(:status) { write(holder, '@그룹A @member_one @outsider 오늘 모여요') }

    it 'never appear in a response, except the number for the operator', :aggregate_failures do
      [holder, member, viewer].each do |user|
        get "/api/v1/statuses/#{status.id}", headers: headers_for(user)
        expect(response.parsed_body[:mentions]).to eq []
        expect(response.parsed_body[:community_group]).to eq({ 'id' => group.id.to_s, 'name' => '그룹A', 'deleted' => false })
        expect(response.body).to_not include('member_two')

        get "/api/v1/statuses/#{status.id}/context", headers: headers_for(user)
        expect(response.body).to_not include('member_two')
      end

      get "/api/v1/statuses/#{status.id}", headers: headers_for(operator)
      expect(response.parsed_body).to include(mentions: [], community_group: include(recipients_count: 2))
    end

    it 'links written names alike, member or not', :aggregate_failures do
      get "/api/v1/statuses/#{status.id}", headers: headers_for(holder)

      expect(response.parsed_body[:content]).to include('>member_one<', '>outsider<')
      expect(sees?(outsider, status)).to be false
      expect(notified_statuses(outsider)).to be_empty
    end

    it 'are missing from the ActivityPub representation and data export', :aggregate_failures do
      json = ActiveModelSerializers::SerializableResource.new(status, serializer: ActivityPub::NoteSerializer, adapter: ActivityPub::Adapter).to_json

      expect(json).to_not include('member_one"', 'member_two')
      expect(ActivityPub::TagManager.instance.to(status)).to be_empty
      expect(ActivityPub::TagManager.instance.cc(status)).to be_empty
    end

    it 'are missing from the streamed payload', :aggregate_failures do
      Rails.cache.clear

      expect(StatusCacheHydrator.new(status).hydrate(member.account)).to include(mentions: [], community_group: { id: group.id.to_s, name: '그룹A', deleted: false })
      expect(StatusCacheHydrator.new(status).hydrate(operator.account)[:community_group]).to include(recipients_count: 2)
    end

    it 'are not revealed by the allowed_mentions check' do
      post '/api/v1/statuses', headers: headers_for(holder), params: { status: '@그룹A 안녕', allowed_mentions: [''] }

      expect(response).to have_http_status(200)
    end

    it 'are not revealed by blocking another member' do
      member.account.block!(other_member.account)
      another = write(holder, '@그룹A @member_two 또 모여요')

      expect(notified_statuses(member)).to include(another.id)
    end
  end

  describe 'replies' do
    let!(:status) { write(holder, '@그룹A 오늘 모여요') }

    it 'are seen by the whole group and notify only the people written in them', :aggregate_failures do
      reply = write(member, "@#{holder.account.username} @outsider 갈게요", in_reply_to_id: status.id, visibility: 'direct')

      expect(reply).to have_attributes(visibility: 'limited', community_group: group)
      expect(sees?(other_member, reply)).to be true
      expect(sees?(outsider, reply)).to be false
      expect(notified_statuses(other_member)).to_not include(reply.id)
      expect(ids_at(other_member, '/api/v1/pending_mentions')).to_not include(reply.id)
      expect(status.reload.replies_count).to eq 1

      get "/api/v1/statuses/#{status.id}/context", headers: headers_for(other_member)
      expect(response.parsed_body[:descendants].pluck(:id)).to eq [reply.id.to_s]
    end

    it 'notify the operator when written, and stay hidden once the permission is gone', :aggregate_failures do
      reply = write(member, "@#{viewer.account.username} 봐 주세요", in_reply_to_id: status.id)
      expect(notified_statuses(viewer)).to eq [reply.id]
      expect(ids_at(viewer, '/api/v1/pending_mentions')).to eq [reply.id]

      viewer.update!(role: nil)
      expect(sees?(viewer, reply)).to be false
      expect(ids_at(viewer, '/api/v1/pending_mentions')).to be_empty
      expect(ids_at(viewer, "/api/v1/accounts/#{member.account_id}/statuses")).to be_empty
    end

    it 'cannot switch to another group' do
      Fabricate(:community_group, name: '그룹B')
      post '/api/v1/statuses', headers: headers_for(holder), params: { status: '@그룹B 여기요', in_reply_to_id: status.id }

      expect(response).to have_http_status(422)
    end
  end

  describe 'people without the permission' do
    it 'write the group name as ordinary text', :aggregate_failures do
      status = write(member, '@그룹A 안녕')

      # 커뮤 서버: 모든 글은 팔로워 전용이다(2026-12-18 결정). 팔로워는 보통 글처럼 본다.
      outsider.account.follow!(member.account)
      expect(status).to have_attributes(visibility: 'private', community_group: nil)
      expect(sees?(outsider, status)).to be true
      expect(notified_statuses(other_member)).to be_empty
    end
  end

  describe 'membership changes' do
    let!(:status) { write(holder, '@그룹A 오늘 모여요') }

    it 'hides every post from a removed member at once', :aggregate_failures do
      post "/api/v1/statuses/#{status.id}/bookmark", headers: headers_for(member)
      post "/api/v1/statuses/#{status.id}/favourite", headers: headers_for(member)
      expect(ids_at(member, '/api/v1/bookmarks')).to eq [status.id]

      group.remove_member!(member.account)

      expect(sees?(member, status)).to be false
      expect(ids_at(member, '/api/v1/timelines/home')).to be_empty
      expect(ids_at(member, '/api/v1/pending_mentions')).to be_empty
      expect(ids_at(member, '/api/v1/bookmarks')).to be_empty
      expect(ids_at(member, '/api/v1/favourites')).to be_empty
      expect(ids_at(member, "/api/v1/accounts/#{holder.account_id}/statuses")).to be_empty
      expect(notified_statuses(member)).to be_empty
      expect(sees?(other_member, status)).to be true
    end

    it 'does not deliver late jobs to a removed member', :aggregate_failures do
      mention = status.mentions.find_by(account: member.account)
      group.memberships.where(account: member.account).delete_all
      Notification.delete_all

      NotifyService.new.call(member.account, :mention, mention)
      NotifyService.new.call(member.account, :status, status)

      expect(Notification.where(account: member.account)).to be_empty
      expect(FeedManager.instance.filter(:home, status, member.account)).to eq :filter
    end

    it 'shows earlier posts to a new member without notifying them', :aggregate_failures do
      group.add_member!(outsider.account)

      expect(sees?(outsider, status)).to be true
      expect(ids_at(outsider, "/api/v1/accounts/#{holder.account_id}/statuses")).to eq [status.id]
      expect(ids_at(outsider, '/api/v1/pending_mentions')).to be_empty
      expect(notified_statuses(outsider)).to be_empty
    end

    it 'leaves posts of a deleted group to the operator and the author', :aggregate_failures do
      reply = write(member, '갈게요', in_reply_to_id: status.id)
      group.dissolve!

      expect([operator, holder].map { |user| sees?(user, status) }).to all(be true)
      expect([member, other_member].map { |user| sees?(user, status) }).to all(be false)
      expect(sees?(member, reply)).to be true
      expect(sees?(holder, reply)).to be false

      post '/api/v1/statuses', headers: headers_for(holder), params: { status: '답글', in_reply_to_id: status.id }
      expect(response).to have_http_status(422)
    end
  end

  describe 'editing' do
    it 'cannot turn a published post into a group post' do
      status = write(holder, '안녕')
      put "/api/v1/statuses/#{status.id}", headers: headers_for(holder), params: { status: '@그룹A 안녕' }

      expect(response).to have_http_status(422)
    end

    it 'keeps the group even if its name is removed from the text', :aggregate_failures do
      status = write(holder, '@그룹A 안녕')
      put "/api/v1/statuses/#{status.id}", headers: headers_for(holder), params: { status: '@outsider 안녕' }

      expect(response).to have_http_status(200)
      expect(sees?(member, status)).to be true
      expect(sees?(outsider, status)).to be false
      expect(status.mentions.pluck(:account_id)).to contain_exactly(member.account_id, other_member.account_id)
    end
  end

  describe 'quotes' do
    it 'do not show a group post to the person it quotes', :aggregate_failures do
      # 커뮤 서버: 원글은 팔로워 전용이라 인용하거나 인용 목록을 보려면 원글을 볼 수 있어야 한다
      holder.account.follow!(outsider.account)
      member.account.follow!(outsider.account)
      quoted = write(outsider, '원글', quote_approval_policy: 'public')
      status = write(holder, '@그룹A 이것 보세요', quoted_status_id: quoted.id)

      expect(status.quote).to be_accepted
      expect(sees?(outsider, status)).to be false
      expect(notified_statuses(outsider)).to be_empty
      expect(ids_at(outsider, "/api/v1/statuses/#{quoted.id}/quotes")).to be_empty
      expect(ids_at(member, "/api/v1/statuses/#{quoted.id}/quotes")).to eq [status.id]

      post "/api/v1/statuses/#{quoted.id}/quotes/#{status.id}/revoke", headers: headers_for(outsider)
      expect(response).to have_http_status(404)
      expect(response.body).to_not include('보세요')
    end
  end

  describe 'a group that changed while writing' do
    it 'stops the post', :aggregate_failures do
      group.update!(name: '새이름')

      expect { post '/api/v1/statuses', headers: headers_for(holder), params: { status: '@그룹A 비밀', community_group_id: group.id } }
        .to_not change(Status, :count)
      expect(response).to have_http_status(422)
    end

    it 'keeps a scheduled post unpublished', :aggregate_failures do
      post '/api/v1/statuses', headers: headers_for(holder), params: { status: '@그룹A 비밀', visibility: 'public', scheduled_at: 1.hour.from_now.iso8601 }
      expect(response).to have_http_status(200)
      scheduled = ScheduledStatus.last
      group.update!(name: '새이름')

      travel_to 2.hours.from_now do
        expect { PublishScheduledStatusWorker.new.perform(scheduled.id) }.to_not change(Status, :count)
        expect(ScheduledStatus.exists?(scheduled.id)).to be true

        group.update!(name: '그룹A')
        PublishScheduledStatusWorker.new.perform(scheduled.id)
        expect(Status.last).to have_attributes(visibility: 'limited', community_group: group)
        expect(ScheduledStatus.exists?(scheduled.id)).to be false
      end
    end
  end

  describe 'the mark for posts seen by permission' do
    it 'appears only for viewers outside the group', :aggregate_failures do
      status = write(holder, '@그룹A 안녕')
      get "/api/v1/statuses/#{status.id}", headers: headers_for(viewer)
      expect(response.parsed_body[:viewed_by_permission]).to be true

      group.add_member!(viewer.account)
      get "/api/v1/statuses/#{status.id}", headers: headers_for(viewer)
      expect(response.parsed_body).to_not have_key(:viewed_by_permission)
    end
  end
end
