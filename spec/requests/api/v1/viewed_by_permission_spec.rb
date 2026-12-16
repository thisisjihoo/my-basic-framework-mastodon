# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: "열람 권한으로 보는 글" 표시
RSpec.describe 'Viewed by permission' do
  let(:role)    { Fabricate(:user_role, permissions: UserRole::FLAGS[:view_all_content]) }
  let(:user)    { Fabricate(:user, role: role) }
  let(:viewer)  { user.account }
  let(:token)   { Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read') }
  let(:headers) { { 'Authorization' => "Bearer #{token.token}" } }
  let(:author)  { Fabricate(:user).account }

  def flag_for(status)
    get "/api/v1/statuses/#{status.id}", headers: headers

    expect(response).to have_http_status(200)
    response.parsed_body[:viewed_by_permission]
  end

  it 'marks only posts that the viewer could not see without the permission', :aggregate_failures do
    expect(flag_for(Fabricate(:status, account: author, visibility: :private))).to be true
    expect(flag_for(Fabricate(:status, account: author, visibility: :direct))).to be true
    expect(flag_for(Fabricate(:status, account: author, visibility: :public))).to be_nil
    expect(flag_for(Fabricate(:status, account: author, visibility: :unlisted))).to be_nil
    expect(flag_for(Fabricate(:status, account: viewer, visibility: :private))).to be_nil
  end

  it 'does not mark posts the viewer is mentioned in' do
    status = Fabricate(:status, account: author, visibility: :direct)
    Fabricate(:mention, status: status, account: viewer)

    expect(flag_for(status)).to be_nil
  end

  context 'when the viewer follows the author' do
    before { viewer.follow!(author) }

    it 'marks only direct messages', :aggregate_failures do
      expect(flag_for(Fabricate(:status, account: author, visibility: :private))).to be_nil
      expect(flag_for(Fabricate(:status, account: author, visibility: :direct))).to be true
    end
  end

  context 'when the viewer has no permission' do
    let(:user) { Fabricate(:user) }

    it 'never includes the flag' do
      viewer.follow!(author)
      status = Fabricate(:status, account: author, visibility: :private)
      get "/api/v1/statuses/#{status.id}", headers: headers

      expect(response.parsed_body).to_not have_key(:viewed_by_permission)
    end
  end

  it 'includes the flag in timelines and quoted or boosted posts come from the original', :aggregate_failures do
    hidden = Fabricate(:status, account: author, visibility: :private)
    boost  = Fabricate(:status, account: author, reblog: hidden, visibility: :private)

    get '/api/v1/timelines/home', headers: headers

    found = response.parsed_body.find { |item| item[:id] == hidden.id.to_s }
    expect(found[:viewed_by_permission]).to be true

    get "/api/v1/statuses/#{boost.id}", headers: headers
    expect(response.parsed_body).to_not have_key(:viewed_by_permission)
    expect(response.parsed_body[:reblog][:viewed_by_permission]).to be true
  end

  it 'includes the flag in the streaming payload only for the permission holder', :aggregate_failures do
    status   = Fabricate(:status, account: author, visibility: :private)
    follower = Fabricate(:user).account
    follower.follow!(author)

    expect(StatusCacheHydrator.new(status).hydrate(viewer)[:viewed_by_permission]).to be true
    expect(StatusCacheHydrator.new(status).hydrate(follower)).to_not have_key(:viewed_by_permission)
  end
end
