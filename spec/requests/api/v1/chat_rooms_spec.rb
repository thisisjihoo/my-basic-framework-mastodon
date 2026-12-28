# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 채팅(공식 DM 위에 만든 방). 참여자인지 서버가 검사한다.
RSpec.describe 'Chat rooms' do
  let(:alice) { Fabricate(:user) }
  let(:bob) { Fabricate(:user) }
  let(:carol) { Fabricate(:user) }
  let(:outsider) { Fabricate(:user) }
  let(:operator) { Fabricate(:owner_user) }
  let(:viewer) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:view_all_content])) }

  def headers_for(user, application: nil)
    token = Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read write', application: application || Fabricate(:application))
    { 'Authorization' => "Bearer #{token.token}" }
  end

  def create_room(user, *others)
    post '/api/v1/chat_rooms', headers: headers_for(user), params: { account_ids: others.map(&:account_id) }
    expect(response).to have_http_status(200)
    ChatRoom.find(response.parsed_body[:id])
  end

  def send_message(user, room, text)
    post "/api/v1/chat_rooms/#{room.id}/messages", headers: headers_for(user), params: { text: text }
    response
  end

  def messages_of(user, room)
    get "/api/v1/chat_rooms/#{room.id}/messages", headers: headers_for(user)
    response
  end

  describe 'creating rooms' do
    it 'reuses the 1:1 room while both are still in it', :aggregate_failures do
      room = create_room(alice, bob)
      expect(create_room(bob, alice)).to eq room
      expect(room.group).to be false
      expect(room.active_memberships.pluck(:account_id)).to contain_exactly(alice.account_id, bob.account_id)
    end

    it 'makes a group room for two or more people' do
      room = create_room(alice, bob, carol)
      expect(room.group).to be true
    end

    it 'names a group room so every member sees that name, and ignores names for 1:1 rooms', :aggregate_failures do
      post '/api/v1/chat_rooms', headers: headers_for(alice), params: { account_ids: [bob.account_id, carol.account_id], name: '  모험   파티 ' }
      expect(response).to have_http_status(200)
      expect(response.parsed_body[:name]).to eq '모험 파티'
      room = ChatRoom.find(response.parsed_body[:id])
      send_message(alice, room, '안녕')

      get "/api/v1/chat_rooms/#{room.id}", headers: headers_for(bob)
      expect(response.parsed_body[:name]).to eq '모험 파티'

      post '/api/v1/chat_rooms', headers: headers_for(alice), params: { account_ids: [bob.account_id], name: '둘만' }
      expect(response.parsed_body[:name]).to be_nil
    end

    it 'leaves the name empty when none is given, and refuses names over 30 characters', :aggregate_failures do
      post '/api/v1/chat_rooms', headers: headers_for(alice), params: { account_ids: [bob.account_id, carol.account_id], name: '   ' }
      expect(response.parsed_body[:name]).to be_nil

      post '/api/v1/chat_rooms', headers: headers_for(alice), params: { account_ids: [bob.account_id, carol.account_id], name: '가' * 31 }
      expect(response).to have_http_status(422)
    end

    it 'refuses people who blocked me', :aggregate_failures do
      bob.account.block!(alice.account)
      post '/api/v1/chat_rooms', headers: headers_for(alice), params: { account_ids: [bob.account_id] }
      expect(response).to have_http_status(422)
    end

    it 'refuses accounts that cannot sign in' do
      bob.update!(approved: false)
      post '/api/v1/chat_rooms', headers: headers_for(alice), params: { account_ids: [bob.account_id] }
      expect(response).to have_http_status(422)
    end

    it 'shows an empty room only to the person who made it', :aggregate_failures do
      create_room(alice, bob)

      get '/api/v1/chat_rooms', headers: headers_for(alice)
      expect(response.parsed_body.size).to eq 1
      get '/api/v1/chat_rooms', headers: headers_for(bob)
      expect(response.parsed_body).to be_empty
    end

    # 메뉴의 "님과 채팅"을 눌러 보기만 한 빈 방이 운영 전체 목록을 채우지 않게(#70)
    it 'leaves empty rooms of others out of the operator list until someone talks', :aggregate_failures do
      room = create_room(alice, bob)
      own  = create_room(operator, carol)

      get '/api/v1/chat_rooms', headers: headers_for(operator), params: { all: true }
      expect(response.parsed_body.pluck(:id)).to eq [own.id.to_s]

      send_message(alice, room, '안녕')
      get '/api/v1/chat_rooms', headers: headers_for(operator), params: { all: true }
      expect(response.parsed_body.pluck(:id)).to contain_exactly(room.id.to_s, own.id.to_s)
    end
  end

  describe 'messages' do
    let(:room) { create_room(alice, bob, carol) }

    it 'sends a DM to the other members and hides the leading mentions', :aggregate_failures do
      expect(send_message(alice, room, '안녕')).to have_http_status(200)

      status = room.messages.last
      expect(status.visibility).to eq 'direct'
      expect(status.conversation_id).to eq room.conversation_id
      expect(status.mentions.pluck(:account_id)).to contain_exactly(bob.account_id, carol.account_id)
      expect(response.parsed_body[:text]).to eq '안녕'

      send_message(bob, room, '반가워')
      expect(room.messages.reorder(:id).last.in_reply_to_id).to eq status.id
      expect(room.messages.count).to eq 2
    end

    it 'counts members who have not read each message', :aggregate_failures do
      send_message(alice, room, '하나')
      expect(response.parsed_body[:unread_count]).to eq 2

      post "/api/v1/chat_rooms/#{room.id}/read", headers: headers_for(bob)
      expect(messages_of(alice, room).parsed_body.first[:unread_count]).to eq 1
    end

    it 'does not lower the count for people who turned read receipts off, and hides the count from them', :aggregate_failures do
      carol.settings.update(chat_read_receipts: false)
      carol.save!
      send_message(alice, room, '하나')

      post "/api/v1/chat_rooms/#{room.id}/read", headers: headers_for(carol)
      expect(messages_of(alice, room).parsed_body.first[:unread_count]).to eq 2
      expect(messages_of(carol, room).parsed_body.first[:unread_count]).to be_nil
    end

    it 'counts rooms with unread messages for the badge', :aggregate_failures do
      send_message(alice, room, '하나')
      get '/api/v1/chat_rooms/unread_count', headers: headers_for(bob)
      expect(response.parsed_body[:count]).to eq 1

      post "/api/v1/chat_rooms/#{room.id}/read", headers: headers_for(bob)
      get '/api/v1/chat_rooms/unread_count', headers: headers_for(bob)
      expect(response.parsed_body[:count]).to eq 0

      get '/api/v1/chat_rooms/unread_count', headers: headers_for(alice)
      expect(response.parsed_body[:count]).to eq 0
    end

    it 'does not count messages from people hidden by a block for the badge' do
      send_message(carol, room, '차단 전에 보냄')
      post "/api/v1/chat_rooms/#{room.id}/read", headers: headers_for(bob)
      bob.account.block!(carol.account)
      send_message(carol, room, '차단 뒤에 보냄')

      get '/api/v1/chat_rooms/unread_count', headers: headers_for(bob)
      expect(response.parsed_body[:count]).to eq 0
    end

    it 'marks messages read only up to the one the screen showed', :aggregate_failures do
      shown = send_message(alice, room, '화면에 보인 메시지').parsed_body[:id]
      send_message(alice, room, '화면이 불러온 뒤에 온 메시지')

      post "/api/v1/chat_rooms/#{room.id}/read", headers: headers_for(bob), params: { last_read_id: shown }
      expect(room.membership_for(bob.account).last_read_status_id).to eq shown.to_i

      get '/api/v1/chat_rooms/unread_count', headers: headers_for(bob)
      expect(response.parsed_body[:count]).to eq 1
    end

    it 'rejects attachments, polls and quotes for DMs' do
      media = Fabricate(:media_attachment, account: alice.account)
      expect { PostStatusService.new.call(alice.account, text: '사진', visibility: :direct, media_ids: [media.id]) }.to raise_error(Mastodon::ValidationError)
    end

    it 'keeps chat messages out of the home feed, the profile, pending mentions and web notifications', :aggregate_failures do
      bob.account.follow!(alice.account)
      send_message(alice, room, '비밀')
      status = room.messages.last
      FanOutOnWriteService.new.call(status)

      expect(HomeFeed.new(bob.account).get(10).map(&:id)).to_not include(status.id)
      expect(HomeFeed.new(alice.account).get(10).map(&:id)).to_not include(status.id)
      # 운영 계정·열람 권한자의 홈(데이터베이스에서 모든 글을 읽음)과 퍼블릭 탭에도 들어가지 않는다.
      [operator, viewer].each do |user|
        expect(HomeFeed.new(user.account).get(10).map(&:id)).to_not include(status.id)
        expect(HomeFeed.new(user.account).get_without_mentions(10).map(&:id)).to_not include(status.id)
      end
      expect(PendingMentionsQuery.new(bob.account).call).to_not include(status)

      get "/api/v1/accounts/#{alice.account_id}/statuses", headers: headers_for(alice)
      expect(response.parsed_body.pluck(:id)).to_not include(status.id.to_s)

      mention = status.mentions.find_by(account: bob.account)
      Notification.create!(account: bob.account, activity: mention, type: :mention, from_account: alice.account)

      web = Doorkeeper::Application.find_by(superapp: true) || Fabricate(:application, superapp: true)
      get '/api/v2/notifications', headers: headers_for(bob, application: web)
      expect(response.parsed_body[:notification_groups]).to be_empty

      get '/api/v2/notifications', headers: headers_for(bob)
      expect(response.parsed_body[:notification_groups].size).to eq 1
    end
  end

  describe 'who can read and write' do
    let(:room) { create_room(alice, bob) }

    before { send_message(alice, room, '안녕') }

    it 'hides the room from outsiders', :aggregate_failures do
      expect(messages_of(outsider, room)).to have_http_status(404)
      expect(send_message(outsider, room, '끼어들기')).to have_http_status(404)
      get "/api/v1/chat_rooms/#{room.id}", headers: headers_for(outsider)
      expect(response).to have_http_status(404)
      expect(StatusPolicy.new(outsider.account, room.messages.first).show?).to be false
    end

    it 'shuts out people who left, and stops mentioning them', :aggregate_failures do
      post "/api/v1/chat_rooms/#{room.id}/leave", headers: headers_for(bob)
      expect(response).to have_http_status(200)

      expect(messages_of(bob, room)).to have_http_status(404)
      expect(send_message(bob, room, '다시')).to have_http_status(404)
      expect(StatusPolicy.new(bob.account, room.messages.first).show?).to be false

      send_message(alice, room, "@#{bob.account.username} 거기 있어?")
      expect(room.messages.reorder(:id).last.mentions.pluck(:account_id)).to_not include(bob.account_id)

      get '/api/v1/chat_rooms', headers: headers_for(bob)
      expect(response.parsed_body).to be_empty
    end

    it 'refuses replies in the thread from someone who left, even through the statuses API' do
      post "/api/v1/chat_rooms/#{room.id}/leave", headers: headers_for(bob)
      expect { PostStatusService.new.call(bob.account, text: '앱에서', visibility: :direct, thread: room.messages.first) }.to raise_error(Mastodon::ValidationError)
    end

    it 'lets the operator and view-all holders see every room and write without joining or leaving read marks', :aggregate_failures do
      [operator, viewer].each do |user|
        get '/api/v1/chat_rooms', headers: headers_for(user), params: { all: true }
        expect(response.parsed_body.pluck(:id)).to include(room.id.to_s)
        expect(response.parsed_body.first[:member]).to be false

        expect(messages_of(user, room)).to have_http_status(200)
        post "/api/v1/chat_rooms/#{room.id}/read", headers: headers_for(user)
        expect(room.memberships.find_by(account_id: user.account_id)).to be_nil
        expect(room.active_memberships.find_by(account_id: bob.account_id).last_read_status_id).to be_nil
      end

      expect(send_message(operator, room, '운영 공지')).to have_http_status(200)
      status = room.messages.reorder(:id).last
      expect(status.account_id).to eq operator.account_id
      expect(status.conversation_id).to eq room.conversation_id
      expect(status.mentions.pluck(:account_id)).to contain_exactly(alice.account_id, bob.account_id)
      expect(room.memberships.find_by(account_id: operator.account_id)).to be_nil
    end

    it 'counts rooms the operator is not in for the operator badge, without touching participants read counts', :aggregate_failures do
      get '/api/v1/chat_rooms/unread_count', headers: headers_for(operator)
      expect(response.parsed_body[:count]).to eq 1

      get '/api/v1/chat_rooms', headers: headers_for(operator), params: { all: true }
      expect(response.parsed_body.first[:unread]).to be true

      # 열어 보면 운영 배지만 줄고, 참여자(bob)의 안 읽은 수는 그대로
      post "/api/v1/chat_rooms/#{room.id}/read", headers: headers_for(operator)
      get '/api/v1/chat_rooms/unread_count', headers: headers_for(operator)
      expect(response.parsed_body[:count]).to eq 0
      expect(messages_of(alice, room).parsed_body.first[:unread_count]).to eq 1

      # 새 메시지가 오면 다시 센다
      send_message(bob, room, '또 왔어요')
      get '/api/v1/chat_rooms/unread_count', headers: headers_for(operator)
      expect(response.parsed_body[:count]).to eq 1

      # 권한 없는 사람은 참여하지 않은 방을 세지 않는다
      get '/api/v1/chat_rooms/unread_count', headers: headers_for(outsider)
      expect(response.parsed_body[:count]).to eq 0
    end

    it 'does not show all rooms to people without the permission' do
      get '/api/v1/chat_rooms', headers: headers_for(outsider), params: { all: true }
      expect(response.parsed_body).to be_empty
    end
  end

  describe 'DMs sent outside the chat screen' do
    it 'are grouped into a room with the people they mention', :aggregate_failures do
      status = PostStatusService.new.call(alice.account, text: "@#{bob.account.username} 앱에서 보냄", visibility: :direct)
      room = ChatRoom.for_status(status)

      expect(room).to be_present
      expect(room.active_memberships.pluck(:account_id)).to contain_exactly(alice.account_id, bob.account_id)

      reply = PostStatusService.new.call(bob.account, text: "@#{alice.account.username} 답장", visibility: :direct, thread: status)
      expect(ChatRoom.for_status(reply)).to eq room
    end

    it 'make a new room for a DM reply to a post without a room, without exposing other DMs in that thread', :aggregate_failures do
      public_post = PostStatusService.new.call(alice.account, text: '공개 글', visibility: :public)
      others_dm = Status.create!(account: carol.account, text: "@#{outsider.account.username} 남의 DM", visibility: :direct, thread: public_post)
      others_dm.mentions.create!(account: outsider.account)

      reply = PostStatusService.new.call(bob.account, text: "@#{alice.account.username} 앱에서 DM 답장", visibility: :direct, thread: public_post)
      room = ChatRoom.for_status(reply)

      expect(room).to be_present
      expect(reply.conversation_id).to_not eq public_post.conversation_id
      expect(room.messages).to contain_exactly(reply)
      expect(ChatRoom.for_status(others_dm)).to be_nil

      get "/api/v1/statuses/#{others_dm.id}", headers: headers_for(alice)
      expect(response).to have_http_status(404)
      get "/api/v1/statuses/#{others_dm.id}", headers: headers_for(outsider)
      expect(response).to have_http_status(200)
    end

    it 'stay out of the home feed when it is rebuilt' do
      status = PostStatusService.new.call(alice.account, text: "@#{bob.account.username} 앱에서 보냄", visibility: :direct)
      FeedManager.instance.populate_home(alice.account)

      expect(HomeFeed.new(alice.account).get(20).map(&:id)).to_not include(status.id)
    end

    it 'do not turn @group into a group post' do
      group = Fabricate(:community_group, name: '탐험대')
      status = PostStatusService.new.call(operator.account, text: "@#{bob.account.username} @탐험대 안녕", visibility: :direct)
      expect(status.community_group_id).to be_nil
      expect(group.reload).to be_present
    end
  end
end
