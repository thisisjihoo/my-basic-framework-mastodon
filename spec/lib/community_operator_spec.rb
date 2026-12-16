# frozen_string_literal: true

require 'rails_helper'

RSpec.describe CommunityOperator do
  let(:owner_role) { Fabricate(:user_role, name: 'Owner', permissions: UserRole::FLAGS[:administrator], position: 1000) }
  let(:admin_role) { Fabricate(:user_role, name: 'Admin', permissions: UserRole::FLAGS[:manage_users] | UserRole::FLAGS[:manage_invites], position: 100) }

  let(:viewer_role) { Fabricate(:user_role, name: 'Viewer', permissions: UserRole::FLAGS[:view_all_content], position: 50) }

  let!(:operator) { Fabricate(:user, role: owner_role).account }
  let!(:admin)    { Fabricate(:user, role: admin_role).account }
  let!(:viewer)   { Fabricate(:user, role: viewer_role).account }
  let!(:member)   { Fabricate(:user).account }

  describe '.operator?' do
    it '소유자 역할(administrator 권한)만 운영 계정이다' do
      expect(described_class.operator?(operator)).to be true
      expect(described_class.operator?(admin)).to be false
      expect(described_class.operator?(viewer)).to be false
      expect(described_class.operator?(member)).to be false
      expect(described_class.operator?(nil)).to be false
    end

    it '원격 계정은 운영 계정이 아니다' do
      expect(described_class.operator?(Fabricate(:account, domain: 'example.com'))).to be false
    end
  end

  describe '.view_all?' do
    it '소유자와 모든 글 열람 권한을 받은 역할만 볼 수 있다' do
      expect(described_class.view_all?(operator)).to be true
      expect(described_class.view_all?(viewer)).to be true
      expect(described_class.view_all?(admin)).to be false
      expect(described_class.view_all?(member)).to be false
      expect(described_class.view_all?(nil)).to be false
    end

    it '원격 계정은 볼 수 없다' do
      expect(described_class.view_all?(Fabricate(:account, domain: 'example.com'))).to be false
    end

    it '사용 중지된 계정은 권한이 있어도 볼 수 없고 실시간 대상에서도 빠진다' do
      viewer.user.update!(disabled: true)

      expect(described_class.view_all?(viewer.reload)).to be false
      expect(described_class.view_all_account_ids).to contain_exactly(operator.id)
    end

    it '역할에서 권한을 빼면 더 이상 볼 수 없다' do
      viewer_role.update!(permissions: UserRole::FLAGS[:manage_reports])

      expect(described_class.view_all?(viewer.reload)).to be false
    end
  end

  describe '.view_all_account_ids' do
    it '소유자와 모든 글 열람 권한자의 ID만 돌려준다' do
      expect(described_class.view_all_account_ids).to contain_exactly(operator.id, viewer.id)
    end
  end

  describe 'UserRole' do
    it '모든 사람(기본) 역할에는 모든 글 열람 권한을 줄 수 없다' do
      everyone = UserRole.everyone
      everyone.permissions = UserRole::FLAGS[:invite_users] | UserRole::FLAGS[:view_all_content]

      expect(everyone).to_not be_valid
    end

    it '자기에게 없는 모든 글 열람 권한은 남에게 줄 수 없다' do
      manager_role = Fabricate(:user_role, name: 'Manager', permissions: UserRole::FLAGS[:manage_roles], position: 500)
      manager = Fabricate(:user, role: manager_role).account
      role = UserRole.new(name: 'Helper', position: 10, permissions: UserRole::FLAGS[:view_all_content])
      role.current_account = manager

      expect(role).to_not be_valid
    end

    it '역할 순위가 높아도 열람 권한이 없는 사람은 열람 역할을 남에게 붙일 수 없다' do
      manager_role = Fabricate(:user_role, name: 'Manager', permissions: UserRole::FLAGS[:manage_roles], position: 500)
      manager = Fabricate(:user, role: manager_role).account
      target = Fabricate(:user)
      target.current_account = manager
      target.role = viewer_role

      expect(target).to_not be_valid
      expect(target.errors[:role_id]).to be_present
    end

    it '소유자는 열람 역할을 붙일 수 있고, 관리자는 열람 권한이 없는 역할은 그대로 붙일 수 있다' do
      target = Fabricate(:user)
      target.current_account = operator
      target.role = viewer_role
      expect(target).to be_valid

      manager_role = Fabricate(:user_role, name: 'Manager', permissions: UserRole::FLAGS[:manage_roles], position: 500)
      helper_role  = Fabricate(:user_role, name: 'Helper', permissions: UserRole::FLAGS[:manage_reports], position: 10)
      other = Fabricate(:user)
      other.current_account = Fabricate(:user, role: manager_role).account
      other.role = helper_role
      expect(other).to be_valid
    end

    it '역할 편집 화면의 커뮤 서버 분류에 권한이 있다' do
      expect(UserRole::Flags::CATEGORIES[:community]).to include(:view_all_content)
    end
  end

  # 운영 계정의 홈에 새 글·수정·삭제를 실시간으로 보낸다.
  describe 'streaming' do
    let!(:operator)  { Fabricate(:user, role: owner_role, current_sign_in_at: Time.now.utc).account }
    let!(:viewer)    { Fabricate(:user, role: viewer_role, current_sign_in_at: Time.now.utc).account }
    let!(:member)    { Fabricate(:user, current_sign_in_at: Time.now.utc).account }
    let(:author)     { Fabricate(:user).account }

    before do
      redis.set("subscribed:timeline:#{operator.id}", '1')
      redis.set("subscribed:timeline:#{viewer.id}", '1')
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

      it '모든 글 열람 권한을 받은 사람에게도 보낸다' do
        status = Fabricate(:status, account: author, visibility: :direct)
        described_class.new.call(status)

        expect(PushUpdateWorker).to have_enqueued_sidekiq_job(viewer.id, status.id, "timeline:#{viewer.id}", { 'update' => nil })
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

  describe '.permission_only_status_ids' do
    let(:role)   { Fabricate(:user_role, permissions: UserRole::FLAGS[:view_all_content]) }
    let(:viewer) { Fabricate(:user, role: role).account }
    let(:plain)  { Fabricate(:user).account }

    # 권한이 없는 같은 처지의 계정이 StatusPolicy로 못 보는 글과 정확히 같아야 한다.
    it 'matches what the normal policy would hide', :aggregate_failures do
      stranger, followed, blocker = Array.new(3) { Fabricate(:user).account }

      [viewer, plain].each do |account|
        account.follow!(followed)
        blocker.block!(account)
      end

      visibilities = %i(public unlisted private direct limited)
      statuses = [stranger, followed, blocker].flat_map do |author|
        visibilities.flat_map do |visibility|
          mentioning = Fabricate(:status, account: author, visibility: visibility)
          [viewer, plain].each { |account| Fabricate(:mention, status: mentioning, account: account) }

          [Fabricate(:status, account: author, visibility: visibility), mentioning]
        end
      end

      hidden = statuses.reject { |status| StatusPolicy.new(plain, status.reload).show? }.to_set(&:id)

      expect(hidden).to_not be_empty
      expect(described_class.permission_only_status_ids(viewer, statuses)).to eq hidden
      expect(described_class.permission_only_status_ids(plain, statuses)).to be_empty
    end
  end
end
