# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 운영 계정이 만든 초대 링크로 가입하면 이메일 확인 없이 바로 확인 처리한다.
# 초대 링크 만들기 화면의 기본값은 사용 1회, 1일 뒤 만료다.
RSpec.describe 'Community invite signup' do
  # 가입을 닫기 전에 만들어야 승인된 계정이 된다.
  let!(:operator) { Fabricate(:owner_user) }

  def sign_up(invite_code: nil)
    post user_registration_path, params: {
      user: {
        account_attributes: { username: 'newbie' },
        email: 'newbie@example.com',
        password: '12345678',
        password_confirmation: '12345678',
        agreement: 'true',
        invite_code: invite_code,
      },
    }
  end

  def new_user
    User.find_by(email: 'newbie@example.com')
  end

  around do |example|
    queue_adapter = ActiveJob::Base.queue_adapter
    ActiveJob::Base.queue_adapter = :test
    example.run
    ActiveJob::Base.queue_adapter = queue_adapter
  end

  before { Setting.registrations_mode = 'none' }

  context 'with an invite created by the operator' do
    let(:invite) { Fabricate(:invite, user: operator, max_uses: 1, expires_at: 1.day.from_now) }

    it '이메일 확인 없이 확인·승인되고 확인 메일을 보내지 않는다' do
      expect { sign_up(invite_code: invite.code) }
        .to_not have_enqueued_mail(UserMailer, :confirmation_instructions)

      expect(new_user).to be_present
        .and have_attributes(confirmed?: true, approved?: true, invite: invite)
      expect(invite.reload.uses).to eq 1
    end

    it '새 계정은 비공개(팔로우 승인제)로 시작한다' do
      sign_up(invite_code: invite.code)

      expect(new_user.account).to be_locked
    end

    it '가입하면 바로 로그인된 상태로 넘어간다' do
      sign_up(invite_code: invite.code)

      expect(response).to redirect_to auth_setup_path
      follow_redirect!
      expect(response).to redirect_to root_path
    end

    it '공식 확인 직후와 같은 후속 처리(타임라인 준비)를 한다' do
      expect { sign_up(invite_code: invite.code) }
        .to enqueue_sidekiq_job(BootstrapTimelineWorker)
    end

    it '이미 다 쓴 초대 링크로는 가입할 수 없다' do
      invite.update!(uses: 1)

      sign_up(invite_code: invite.code)

      expect(new_user).to be_nil
    end

    it '만료된 초대 링크로는 가입할 수 없다' do
      invite.update!(expires_at: 1.minute.ago)

      sign_up(invite_code: invite.code)

      expect(new_user).to be_nil
    end
  end

  context 'with an invite created by someone who is not the operator' do
    let(:inviter) { Fabricate(:admin_user).tap { |user| user.update!(approved: true) } }
    let(:invite)  { Fabricate(:invite, user: inviter) }

    it '공식 동작대로 이메일 확인이 필요하다' do
      expect { sign_up(invite_code: invite.code) }
        .to have_enqueued_mail(UserMailer, :confirmation_instructions)

      expect(new_user).to be_present.and have_attributes(confirmed?: false)
    end
  end

  context 'without an invite on open registrations' do
    before { Setting.registrations_mode = 'open' }

    it '공식 동작대로 이메일 확인이 필요하다' do
      expect { sign_up }
        .to have_enqueued_mail(UserMailer, :confirmation_instructions)

      expect(new_user).to be_present.and have_attributes(confirmed?: false)
    end
  end

  describe '초대 링크 만들기 화면의 기본값' do
    before { sign_in operator }

    it '설정 화면에서 사용 1회, 1일 만료가 선택돼 있다' do
      get invites_path

      expect(response.body)
        .to include('<option selected="selected" value="1">')
        .and include(%(<option selected="selected" value="#{1.day.to_i}">))
    end

    it '관리 화면에서도 사용 1회, 1일 만료가 선택돼 있다' do
      get admin_invites_path

      expect(response.body)
        .to include('<option selected="selected" value="1">')
        .and include(%(<option selected="selected" value="#{1.day.to_i}">))
    end

    it '다른 값으로 바꿔서 만들 수 있다' do
      post invites_path, params: { invite: { max_uses: '10', expires_in: '' } }

      expect(Invite.last).to have_attributes(max_uses: 10, expires_at: nil)
    end
  end
end
