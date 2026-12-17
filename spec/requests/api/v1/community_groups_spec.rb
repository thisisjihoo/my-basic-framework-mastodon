# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 그룹 관리 API. 구성원과 인원수는 운영 계정에게만 보인다.
RSpec.describe 'Community groups' do
  let(:operator) { Fabricate(:owner_user) }
  let(:holder) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:manage_community_groups])) }
  let(:viewer) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:view_all_content])) }
  let(:member) { Fabricate(:user) }
  let(:outsider) { Fabricate(:user) }
  let(:group) { Fabricate(:community_group, name: '탐험대') }

  before { group.add_member!(member.account) }

  def headers_for(user, scopes: 'read write')
    { 'Authorization' => "Bearer #{Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes).token}" }
  end

  describe 'people without the permission' do
    let(:requests) do
      path = "/api/v1/community_groups/#{group.id}"

      [
        [:get, '/api/v1/community_groups', {}],
        [:get, path, {}],
        [:post, '/api/v1/community_groups', { name: '새그룹' }],
        [:patch, path, { name: '새이름' }],
        [:delete, path, {}],
        [:get, "#{path}/members", {}],
        [:post, "#{path}/members", { account_id: outsider.account_id }],
        [:delete, "#{path}/members", { account_id: member.account_id }],
      ]
    end

    it 'cannot use any endpoint, even as a member or with the view permission', :aggregate_failures do
      [member, outsider, viewer].product(requests).each do |user, (verb, path, params)|
        send(verb, path, headers: headers_for(user), params: params)
        expect(response).to have_http_status(403)
      end

      expect(group.reload).to have_attributes(name: '탐험대', deleted_at: nil)
      expect(group.accounts).to contain_exactly(member.account)
    end

    it 'requires signing in' do
      get '/api/v1/community_groups'

      expect(response).to have_http_status(401)
    end
  end

  describe 'a person with the group permission' do
    let(:headers) { headers_for(holder) }

    it 'sees names but neither members nor their number', :aggregate_failures do
      get '/api/v1/community_groups', headers: headers
      expect(response.parsed_body).to eq [{ 'id' => group.id.to_s, 'name' => '탐험대' }]

      get "/api/v1/community_groups/#{group.id}", headers: headers
      expect(response.parsed_body).to eq({ 'id' => group.id.to_s, 'name' => '탐험대' })

      get "/api/v1/community_groups/#{group.id}/members", headers: headers
      expect(response).to have_http_status(403)
    end

    it 'gets the same answer whether or not the account already belongs to the group', :aggregate_failures do
      answers = [member, outsider].product(%i(post post delete delete)).map do |user, verb|
        send(verb, "/api/v1/community_groups/#{group.id}/members", headers: headers, params: { account_id: user.account_id })
        [response.status, response.body]
      end

      expect(answers.uniq).to eq [[200, '{}']]
      expect(group.accounts.reload).to be_empty
    end

    it 'creates, renames and deletes groups', :aggregate_failures do
      post '/api/v1/community_groups', headers: headers, params: { name: 'Team_1', account_ids: [member.account_id, outsider.account_id] }
      expect(response).to have_http_status(200)
      expect(response.parsed_body.keys).to contain_exactly('id', 'name')

      created = CommunityGroup.find(response.parsed_body[:id])
      expect(created.accounts).to contain_exactly(member.account, outsider.account)

      patch "/api/v1/community_groups/#{created.id}", headers: headers, params: { name: '새이름' }
      expect(created.reload.name).to eq '새이름'

      delete "/api/v1/community_groups/#{created.id}", headers: headers
      expect(created.reload).to be_discarded
      get "/api/v1/community_groups/#{created.id}", headers: headers
      expect(response).to have_http_status(404)
    end

    it "tells why a name cannot be used in the user's language", :aggregate_failures do
      holder.update!(locale: 'ko')
      post '/api/v1/community_groups', headers: headers, params: { name: 'a-b' }

      expect(response).to have_http_status(422)
      expect(response.parsed_body[:error]).to eq I18n.t('activerecord.errors.models.community_group.attributes.name.invalid', locale: :ko)
    end

    it 'rejects names that are taken by a group or an account', :aggregate_failures do
      Fabricate(:account, username: 'alice')

      ['탐험대', 'ALICE', '빈 칸', '가', '가' * 21, 'a-b', ''].each do |name|
        post '/api/v1/community_groups', headers: headers, params: { name: name }
        expect(response).to have_http_status(422)
      end
    end

    it 'cannot add accounts that are not usable', :aggregate_failures do
      suspended = Fabricate(:user).account.tap(&:suspend!)
      pending   = Fabricate(:user).tap { |user| user.update!(approved: false) }.account

      [suspended, pending, Fabricate(:remote_account)].each do |account|
        post "/api/v1/community_groups/#{group.id}/members", headers: headers, params: { account_id: account.id }
        expect(response).to have_http_status(404)
      end
    end

    it 'needs the write scope to change things' do
      post '/api/v1/community_groups', headers: headers_for(holder, scopes: 'read'), params: { name: '새그룹' }

      expect(response).to have_http_status(403)
    end
  end

  describe 'the operator' do
    it 'sees the members and their number', :aggregate_failures do
      get '/api/v1/community_groups', headers: headers_for(operator)
      expect(response.parsed_body).to eq [{ 'id' => group.id.to_s, 'name' => '탐험대', 'members_count' => 1 }]

      get "/api/v1/community_groups/#{group.id}/members", headers: headers_for(operator)
      expect(response.parsed_body.pluck(:id)).to eq [member.account_id.to_s]
    end
  end
end
