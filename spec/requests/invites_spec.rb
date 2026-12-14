# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Invites' do
  let(:user) { Fabricate(:user) }

  before { sign_in user }

  context 'when not everyone can invite' do
    before { UserRole.everyone.update(permissions: UserRole.everyone.permissions & ~UserRole::FLAGS[:invite_users]) }

    describe 'GET /invites' do
      it 'returns http forbidden' do
        get invites_path

        expect(response)
          .to have_http_status(403)
      end
    end

    describe 'POST /invites' do
      it 'returns http forbidden' do
        post invites_path, params: { invite: { max_users: '10', expires_in: 1800 } }

        expect(response)
          .to have_http_status(403)
      end
    end
  end

  # 커뮤 서버: 초대 링크는 운영 계정만 만든다.
  context 'when everyone can invite but user is not operator' do
    describe 'GET /invites' do
      it 'returns http forbidden' do
        get invites_path

        expect(response)
          .to have_http_status(403)
      end
    end

    describe 'POST /invites' do
      it 'returns http forbidden and does not create an invite' do
        expect { post invites_path, params: { invite: { max_uses: '10', expires_in: 1800 } } }
          .to_not change(Invite, :count)

        expect(response)
          .to have_http_status(403)
      end
    end
  end

  describe 'POST /invites' do
    let(:user) { Fabricate(:owner_user) }

    it 'creates an invite for operator' do
      expect { post invites_path, params: { invite: { max_uses: '10', expires_in: 1800 } } }
        .to change(Invite, :count).by(1)

      expect(response)
        .to redirect_to(invites_path)
    end

    it 'gracefully handles invalid nested params' do
      post invites_path(invite: 'invalid')

      expect(response)
        .to have_http_status(400)
    end
  end
end
