# frozen_string_literal: true

require 'rails_helper'

RSpec.describe CommunityGroup do
  let(:holder) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:manage_community_groups])).account }

  describe '.tagged_by' do
    let!(:group) { Fabricate(:community_group, name: '그룹A') }
    let!(:longer) { Fabricate(:community_group, name: '그룹A대') }
    let!(:latin) { Fabricate(:community_group, name: 'Team') }

    it 'finds a group at the places where a mention works', :aggregate_failures do
      expect(described_class.tagged_by(holder, '@그룹A 모여 주세요')).to eq group
      expect(described_class.tagged_by(holder, '오늘 (@그룹a) 모임')).to eq group
      expect(described_class.tagged_by(holder, '@그룹A대!')).to eq longer
      expect(described_class.tagged_by(holder, '@TEAM')).to eq latin
      expect(described_class.tagged_by(holder, '본문', '경고 @그룹A')).to eq group
      expect(described_class.tagged_by(holder, '@그룹A'.unicode_normalize(:nfd))).to eq group
    end

    it 'finds a group followed by a Korean particle', :aggregate_failures do
      expect(described_class.tagged_by(holder, '@그룹A에게 알려요')).to eq group
      expect(described_class.tagged_by(holder, '@그룹A대는 모여요')).to eq longer
      expect(described_class.tagged_by(holder, '@team은')).to eq latin
    end

    it 'ignores other text', :aggregate_failures do
      expect(described_class.tagged_by(holder, '그룹A')).to be_nil
      expect(described_class.tagged_by(holder, '@그룹B')).to be_nil
      expect(described_class.tagged_by(holder, '@teamwork')).to be_nil
      expect(described_class.tagged_by(holder, '@team@example.com')).to be_nil
      expect(described_class.tagged_by(holder, 'https://example.com/@team')).to be_nil
      expect(described_class.tagged_by(holder, nil)).to be_nil
    end

    it 'ignores groups for people without the permission' do
      expect(described_class.tagged_by(Fabricate(:user).account, '@그룹A')).to be_nil
    end

    it 'refuses more than one group' do
      expect { described_class.tagged_by(holder, '@그룹A @team') }.to raise_error(Mastodon::ValidationError)
    end
  end

  describe 'names' do
    it 'can be used again after the group is deleted' do
      Fabricate(:community_group, name: '탐험대').dissolve!

      expect(Fabricate.build(:community_group, name: '탐험대')).to be_valid
    end

    it 'cannot be used as a username while the group exists', :aggregate_failures do
      group = Fabricate(:community_group, name: 'Team')
      expect(Fabricate.build(:account, username: 'team')).to_not be_valid
      expect(Fabricate.build(:account, username: 'team', domain: 'example.com')).to be_valid

      group.dissolve!
      expect(Fabricate.build(:account, username: 'team')).to be_valid
    end
  end
end
