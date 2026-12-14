# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Admin Invites' do
  describe 'POST /admin/invites' do
    # 커뮤 서버: 초대 링크는 운영 계정(소유자 역할)만 만든다.
    before { sign_in Fabricate(:owner_user) }

    it 'gracefully handles invalid nested params' do
      post admin_invites_path(invite: 'invalid')

      expect(response)
        .to have_http_status(400)
    end
  end
end
