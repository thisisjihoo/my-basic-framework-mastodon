# frozen_string_literal: true

# 한 브라우저에 로그인해 둔 계정들(계정 전환).
#
# 로그인마다 생기는 SessionActivation의 session_id를 암호화 쿠키에 모아 둔다.
# 쿠키에 없는 계정으로는 절대 전환할 수 없다. 비밀번호를 바꾸거나 다른 기기에서
# 세션을 끊으면 SessionActivation이 지워지므로 여기서도 저절로 빠진다.
module BrowserAccountsConcern
  extend ActiveSupport::Concern

  MAX_BROWSER_ACCOUNTS = 10

  included do
    helper_method :browser_sessions, :current_browser_session
  end

  private

  # 로그인한 순서대로, 계정마다 하나씩
  def browser_sessions
    @browser_sessions ||= begin
      ids = (stored_browser_session_ids + [current_browser_session&.session_id]).compact.uniq
      found = SessionActivation.includes(user: :account).where(session_id: ids).index_by(&:session_id)
      usable = ids.filter_map { |id| found[id] }.select { |session| session.user.active_for_authentication? }

      usable.group_by(&:user_id).map { |_, sessions| sessions.find { |session| session == current_browser_session } || sessions.last }
    end
  end

  def current_browser_session
    return unless user_signed_in?

    current_session if current_session&.user_id == current_user.id
  end

  def remember_browser_sessions!
    remembered = browser_sessions.map(&:session_id)

    # 같은 계정으로 다시 로그인했으면 예전 세션은 이 브라우저에서 더 쓰지 않는다.
    SessionActivation.where(session_id: stored_browser_session_ids - remembered).destroy_all

    cookies.encrypted[:_community_accounts] = {
      value: remembered,
      expires: 1.year.from_now,
      httponly: true,
      same_site: :lax,
    }
  end

  # 같은 계정으로 두 번 로그인한 적이 있으면 예전 세션이 남아 있을 수 있다.
  # 그대로 두면 로그아웃한 뒤에도 비밀번호 없이 다시 들어갈 수 있으므로 함께 끊는다.
  def forget_current_account!
    return unless user_signed_in?

    SessionActivation.where(user_id: current_user.id, session_id: stored_browser_session_ids).destroy_all
  end

  def forget_browser_sessions!
    cookies.delete(:_community_accounts)
  end

  # 세션을 끊지 않고 자리만 비운다. 쿠키를 먼저 지워야 Warden의 before_logout이
  # SessionActivation을 지우지 않는다(config/initializers/devise.rb).
  def leave_current_session!
    cookies.delete('_session_id')
    sign_out_all_scopes(false)
    # 앞 계정의 비밀번호 재확인 통과 기록, 돌아갈 주소 등을 넘기지 않는다.
    reset_session
  end

  def enter_browser_session!(session_activation)
    leave_current_session!

    cookies.signed['_session_id'] = {
      value: session_activation.session_id,
      expires: 1.year.from_now,
      httponly: true,
      same_site: :lax,
    }

    sign_in(session_activation.user)
  end

  def stored_browser_session_ids
    @stored_browser_session_ids ||= Array(cookies.encrypted[:_community_accounts]).grep(String)
  end
end
