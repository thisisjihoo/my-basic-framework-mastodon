# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 검색 화면의 계정 검색은 아이디나 이름의 앞부분만 적어도 찾는다.
RSpec.describe AccountSearchService, :search do
  let(:viewer) { Fabricate(:user).account }
  let!(:knight) { Fabricate(:user, account: Fabricate(:account, username: 'north_knight', display_name: '북쪽 기사')).account }

  before { AccountsIndex.import!([knight]) }

  def search(query)
    described_class.new.call(query, viewer, limit: 10, use_searchable_text: true)
  end

  it '앞부분이나 낱말이 맞으면 찾는다' do
    ['north', 'north_knight', '북', '북쪽 기', '기사'].each do |query|
      expect(search(query)).to eq([knight]), query
    end
  end

  it '맞지 않으면 찾지 않는다' do
    expect(search('south')).to be_empty
  end
end
