# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 초대 링크는 운영 계정(소유자 역할)만 만든다. 설정 메뉴의 "초대하기"도 운영 계정에게만 보인다.
RSpec.describe 'Operator invites' do
  let(:invites_link) { %(href="#{invites_path}") }

  before { UserRole.everyone.update(permissions: UserRole::FLAGS[:invite_users]) }

  it '운영 계정에게는 설정 메뉴에 초대하기가 보인다' do
    sign_in Fabricate(:owner_user)
    get settings_preferences_appearance_path

    expect(response.body).to include(invites_link)
  end

  it '관리자 역할과 일반 계정에게는 보이지 않는다' do
    [Fabricate(:admin_user), Fabricate(:user)].each do |user|
      sign_in user
      get settings_preferences_appearance_path

      expect(response.body).to_not include(invites_link)
      sign_out user
    end
  end

  it '관리자 역할은 관리 화면에서도 초대 링크를 만들 수 없다' do
    sign_in Fabricate(:admin_user)

    expect { post admin_invites_path, params: { invite: { max_uses: '10', expires_in: 1800 } } }
      .to_not change(Invite, :count)
    expect(response).to have_http_status(403)
  end
end
