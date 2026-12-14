# frozen_string_literal: true

require 'rails_helper'

RSpec.describe InvitePolicy do
  subject { described_class }

  let(:admin)   { Fabricate(:admin_user).account }
  let(:john)    { Fabricate(:user).account }

  permissions :index? do
    context 'when staff?' do
      it 'permits' do
        expect(subject).to permit(admin, Invite)
      end
    end
  end

  permissions :create? do
    # 커뮤 서버: 초대 링크는 운영 계정(소유자 역할)만 만든다.
    context 'when operator' do
      it 'permits' do
        expect(subject).to permit(Fabricate(:owner_user).account, Invite)
      end
    end

    context 'with privilege but not operator' do
      before do
        UserRole.everyone.update(permissions: UserRole::FLAGS[:invite_users])
      end

      it 'denies' do
        expect(subject).to_not permit(john, Invite)
        expect(subject).to_not permit(admin, Invite)
      end
    end

    context 'when does not have privilege' do
      before do
        UserRole.everyone.update(permissions: UserRole::Flags::NONE)
      end

      it 'denies' do
        expect(subject).to_not permit(john, Invite)
      end
    end
  end

  permissions :deactivate_all? do
    context 'when admin?' do
      it 'permits' do
        expect(subject).to permit(admin, Invite)
      end
    end

    context 'when not admin?' do
      it 'denies' do
        expect(subject).to_not permit(john, Invite)
      end
    end
  end

  permissions :destroy? do
    context 'when owner?' do
      it 'permits' do
        expect(subject).to permit(john, Fabricate(:invite, user: john.user))
      end
    end

    context 'when not owner?' do
      context 'when admin?' do
        it 'permits' do
          expect(subject).to permit(admin, Fabricate(:invite))
        end
      end

      context 'when not admin?' do
        it 'denies' do
          expect(subject).to_not permit(john, Fabricate(:invite))
        end
      end
    end
  end
end
