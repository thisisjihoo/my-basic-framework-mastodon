# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: '@'를 치면 뜨는 사람 추천
RSpec.describe 'Mention suggestions' do
  include_context 'with API authentication', oauth_scopes: 'read:accounts'

  def names
    response.parsed_body.pluck(:username)
  end

  def suggest(query)
    get '/api/v1/mention_suggestions', headers: headers, params: { q: query }
  end

  before do
    Fabricate(:account, username: 'one', display_name: '캐릭터 A')
    Fabricate(:account, username: 'two', display_name: 'Charles')
    Fabricate(:account, username: 'charlie', display_name: '달_빛')
    Fabricate(:account, username: 'chara_b', display_name: '')
    Fabricate(:account, username: 'far', domain: 'example.com', display_name: '캐릭터 먼 곳')
  end

  it 'finds local people whose name starts with the query', :aggregate_failures do
    suggest('캐')
    expect(response).to have_http_status(200)
    expect(names).to eq %w(one)

    suggest('캐릭터 a')
    expect(names).to eq %w(one)

    suggest('릭터')
    expect(names).to be_empty
  end

  it 'uses the username only for people without a name' do
    suggest('CHA')
    expect(names).to eq %w(chara_b two)
  end

  it 'treats wildcards as letters' do
    suggest('달%')
    expect(names).to be_empty
  end

  it 'lists every local person without a query, followed people first', :aggregate_failures do
    user.account.follow!(Account.find_local('one'))

    suggest('')
    expect(names.first).to eq 'one'
    expect(names).to match_array %w(one two charlie chara_b)
  end

  it 'leaves out people who are blocked or cannot be used' do
    user.account.block!(Account.find_local('two'))
    Account.find_local('chara_b').suspend!

    suggest('cha')
    expect(names).to be_empty
  end

  it 'requires a login' do
    get '/api/v1/mention_suggestions'
    expect(response).to have_http_status(401)
  end
end
