# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 글 검색은 볼 수 있는 글 전부에서 찾고, 볼 수 없는 글은 절대 내보내지 않는다.
RSpec.describe StatusesSearchService, :search do
  subject(:service) { described_class.new }

  let(:viewer)   { Fabricate(:user).account }
  let(:followed) { Fabricate(:user).account }
  let(:stranger) { Fabricate(:user).account }

  before { viewer.follow!(followed) }

  def search(query, account = viewer, **options)
    service.call(query, account, limit: 20, **options)
  end

  def write_status(account, text, visibility = :public)
    Fabricate(:status, account: account, text: text, visibility: visibility)
  end

  describe '일반 계정' do
    it '내 글, 공개 글, 팔로우한 사람의 팔로워 전용 글을 찾는다' do
      visible = [
        write_status(viewer, '달빛 하나', :private),
        write_status(stranger, '달빛 둘', :public),
        write_status(stranger, '달빛 셋', :unlisted),
        write_status(followed, '달빛 넷', :private),
      ]

      expect(search('달빛')).to match_array(visible)
    end

    it '팔로우하지 않은 사람의 팔로워 전용 글과 남의 다이렉트 메시지는 찾지 않는다' do
      write_status(stranger, '달빛', :private)
      write_status(stranger, '달빛', :direct)
      write_status(followed, '달빛', :direct)
      write_status(followed, '달빛', :limited)

      expect(search('달빛')).to be_empty
    end

    it '나를 멘션한 글은 공개 범위와 상관없이 찾는다' do
      mentioned = %i(private direct limited).map do |visibility|
        write_status(stranger, '달빛', visibility).tap { |status| status.mentions.create!(account: viewer) }
      end
      StatusesIndex.import!(mentioned)

      expect(search('달빛')).to match_array(mentioned)
    end

    it '팔로우를 끊으면 전에 마음을 누른 팔로워 전용 글도 나오지 않는다' do
      status = write_status(followed, '달빛', :private)
      Fabricate(:favourite, account: viewer, status: status)
      StatusesIndex.import!([status])
      expect(search('달빛')).to eq [status]

      viewer.unfollow!(followed)
      expect(search('달빛', Account.find(viewer.id))).to be_empty
    end

    it '내가 차단한 사람과 나를 차단한 사람의 글은 나오지 않는다' do
      blocked = Fabricate(:user).account
      blocker = Fabricate(:user).account
      viewer.block!(blocked)
      blocker.block!(viewer)
      write_status(blocked, '달빛')
      write_status(blocker, '달빛')

      expect(search('달빛')).to be_empty
    end

    it '볼 수 없는 글이 많아도 볼 수 있는 글이 밀려나지 않는다' do
      visible = write_status(followed, '달빛', :private)
      3.times { write_status(stranger, '달빛', :private) }

      expect(service.call('달빛', viewer, limit: 2)).to eq [visible]
    end

    it 'in:으로 범위를 바꿔도 볼 수 없는 글은 나오지 않는다' do
      stranger.update!(indexable: true)
      hidden = write_status(stranger, '달빛', :private)
      open   = write_status(stranger, '달빛', :public)
      StatusesIndex.import!([hidden, open])
      PublicStatusesIndex.import!([open])

      expect(search('달빛 in:public')).to eq [open]
      expect(search('달빛 in:library')).to be_empty
    end

    it '한 사람의 글만 찾을 때도 같은 기준을 쓴다' do
      write_status(stranger, '달빛', :private)
      open = write_status(stranger, '달빛', :public)
      write_status(followed, '달빛', :private)

      expect(search("from:@#{stranger.username}")).to eq [open]
      expect(search('달빛', account_id: stranger.id)).to eq [open]
    end
  end

  describe '열람 권한' do
    let(:role)   { Fabricate(:user_role, permissions: UserRole::FLAGS[:view_all_content]) }
    let(:holder) { Fabricate(:user, role: role).account }
    let(:owner)  { Fabricate(:owner_user).account }

    it '권한자와 소유자는 모든 글을 찾는다' do
      all = %i(public private direct).map { |visibility| write_status(stranger, '달빛', visibility) }

      expect(search('달빛', holder)).to match_array(all)
      expect(search('달빛', owner)).to match_array(all)
    end

    it '글쓴이가 차단하면 소유자만 찾는다' do
      status = write_status(stranger, '달빛', :private)
      stranger.block!(holder)
      stranger.block!(owner)

      expect(search('달빛', holder)).to be_empty
      expect(search('달빛', owner)).to eq [status]
    end
  end

  describe '한국어' do
    it '단어의 일부만 적어도 찾는다' do
      status = write_status(stranger, '북쪽 성의 기사예요. 검을 들었다.')
      write_status(stranger, '사기꾼이에요.')

      expect(search('기사')).to eq [status]
      expect(search('검')).to eq [status]
      expect(search('북쪽 검을')).to eq [status]
      expect(search('마법사')).to be_empty
    end

    it '영어는 전처럼 단어로 찾는다' do
      status = write_status(stranger, 'The knights are fighting')

      expect(search('knight')).to eq [status]
      expect(search('ight')).to be_empty
    end
  end
end
