# frozen_string_literal: true

# 커뮤 서버: 채팅 메시지 보내기.
# 메시지는 방의 대화에 들어가는 DM이다. 모바일 앱에서도 받을 수 있게 남아 있는 다른 참여자를 모두 @로 부른다.
# 운영 계정·열람 권한자는 참여자가 아니어도 보낼 수 있다(보내면 참여자에게 그 계정 이름으로 보인다).
class ChatMessageService < BaseService
  def call(account, room, text, application: nil)
    raise Mastodon::NotPermittedError unless room.writable_by?(account)

    text = text.to_s.strip
    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.blank') if text.empty?

    recipients = room.active_memberships.includes(:account).where.not(account_id: account.id).map { |membership| "@#{membership.account.acct}" }

    PostStatusService.new.call(
      account,
      text: [*recipients, text].join(' '),
      visibility: :direct,
      thread: room.messages.reorder(id: :desc).first,
      chat_room: room,
      application: application,
      with_rate_limit: true
    )
  end
end
