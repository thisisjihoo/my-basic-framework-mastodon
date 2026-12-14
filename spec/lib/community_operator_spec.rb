# frozen_string_literal: true

require 'rails_helper'

RSpec.describe CommunityOperator do
  let(:owner_role) { Fabricate(:user_role, name: 'Owner', permissions: UserRole::FLAGS[:administrator], position: 1000) }
  let(:admin_role) { Fabricate(:user_role, name: 'Admin', permissions: UserRole::FLAGS[:manage_users] | UserRole::FLAGS[:manage_invites], position: 100) }

  let!(:operator) { Fabricate(:user, role: owner_role).account }
  let!(:admin)    { Fabricate(:user, role: admin_role).account }
  let!(:member)   { Fabricate(:user).account }

  describe '.operator?' do
    it '소유자 역할(administrator 권한)만 운영 계정이다' do
      expect(described_class.operator?(operator)).to be true
      expect(described_class.operator?(admin)).to be false
      expect(described_class.operator?(member)).to be false
      expect(described_class.operator?(nil)).to be false
    end

    it '원격 계정은 운영 계정이 아니다' do
      expect(described_class.operator?(Fabricate(:account, domain: 'example.com'))).to be false
    end
  end

  describe '.account_ids' do
    it '운영 계정의 ID만 돌려준다' do
      expect(described_class.account_ids).to contain_exactly(operator.id)
    end
  end

  # 운영 계정의 홈에 새 글·수정·삭제를 실시간으로 보낸다.
  describe 'streaming' do
    let!(:operator)  { Fabricate(:user, role: owner_role, current_sign_in_at: Time.now.utc).account }
    let!(:member)    { Fabricate(:user, current_sign_in_at: Time.now.utc).account }
    let(:author)     { Fabricate(:user).account }

    before do
      redis.set("subscribed:timeline:#{operator.id}", '1')
      redis.set("subscribed:timeline:#{member.id}", '1')
    end

    describe FanOutOnWriteService do
      it '팔로우하지 않아도 운영 계정에게 팔로워 전용·다이렉트 글을 보낸다' do
        %i(private direct).each do |visibility|
          status = Fabricate(:status, account: author, visibility: visibility)
          described_class.new.call(status)

          expect(PushUpdateWorker).to have_enqueued_sidekiq_job(operator.id, status.id, "timeline:#{operator.id}", { 'update' => nil })
        end
      end

      it '수정이면 update 표시를 붙인다' do
        status = Fabricate(:status, account: author, visibility: :private)
        described_class.new.call(status, update: true)

        expect(PushUpdateWorker).to have_enqueued_sidekiq_job(operator.id, status.id, "timeline:#{operator.id}", { 'update' => true })
      end

      it '일반 계정에게는 보내지 않는다' do
        status = Fabricate(:status, account: author, visibility: :private)
        described_class.new.call(status)

        expect(PushUpdateWorker).to_not have_enqueued_sidekiq_job(member.id, anything, anything, anything)
      end

      it '운영 계정이 차단·뮤트한 사람의 글, 운영 계정 자신의 글은 중복해서 보내지 않는다' do
        operator.mute!(author)
        muted = Fabricate(:status, account: author, visibility: :private)
        own = Fabricate(:status, account: operator, visibility: :private)
        described_class.new.call(muted)
        described_class.new.call(own)

        expect(PushUpdateWorker).to_not have_enqueued_sidekiq_job(operator.id, muted.id, anything, anything)
        # 자기 글은 공식 동작(deliver_to_self)으로 한 번만 간다.
        expect(PushUpdateWorker).to have_enqueued_sidekiq_job(operator.id, own.id, "timeline:#{operator.id}", anything).once
      end

      it '원글이 바로 앞에 있는 부스트는 보내지 않는다' do
        original = Fabricate(:status, account: author, visibility: :public)
        boost = Fabricate(:status, account: member, reblog: original)
        described_class.new.call(boost)

        expect(PushUpdateWorker).to_not have_enqueued_sidekiq_job(operator.id, boost.id, anything, anything)
      end

      it '스트리밍에 접속하지 않았으면 보내지 않는다' do
        redis.del("subscribed:timeline:#{operator.id}")
        status = Fabricate(:status, account: author, visibility: :private)
        described_class.new.call(status)

        expect(PushUpdateWorker).to_not have_enqueued_sidekiq_job(operator.id, status.id, anything, anything)
      end
    end

    describe RemoveStatusService do
      before { allow(redis).to receive(:publish) }

      it '글을 지우면 운영 계정에게 삭제를 알린다' do
        status = Fabricate(:status, account: author, visibility: :private)
        described_class.new.call(status)

        payload = { event: :delete, payload: status.id.to_s }.to_json
        expect(redis).to have_received(:publish).with("timeline:#{operator.id}", payload)
        expect(redis).to_not have_received(:publish).with("timeline:#{member.id}", payload)
      end
    end
  end
end
