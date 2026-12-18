# frozen_string_literal: true

# 커뮤 서버: 새 채팅방.
# 한 명을 고르면 그 사람과의 1:1 방으로 간다(둘 다 남아 있는 방이 없으면 빈 방을 새로 만든다).
# 두 명 이상을 고르면 그룹 방을 새로 만든다("그룹 채팅 만들기" 권한이 있어야 한다).
class ChatRoomCreationService < BaseService
  def call(account, account_ids)
    @account  = account
    @accounts = load_accounts(account_ids)

    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.no_participants') if @accounts.empty?

    if @accounts.size == 1
      existing_direct_room(@accounts.first) || ChatRoom.start!(account, @accounts, group: false)
    else
      raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.group_forbidden') unless CommunityOperator.create_group_chats?(account)

      ChatRoom.start!(account, @accounts, group: true)
    end
  end

  private

  def load_accounts(account_ids)
    ids      = Array(account_ids).map(&:to_i).uniq - [@account.id]
    accounts = CommunityGroup.eligible_accounts.where(id: ids).to_a
    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.invalid_participants') if accounts.size != ids.size

    blocked = accounts.select { |target| @account.blocking?(target) || target.blocking?(@account) }
    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.blocked') if blocked.any?

    accounts
  end

  def existing_direct_room(target)
    mine   = ChatMembership.active.where(account_id: @account.id).select(:chat_room_id)
    theirs = ChatMembership.active.where(account_id: target.id).select(:chat_room_id)

    ChatRoom.where(group: false, id: mine).where(id: theirs).order(id: :desc).first
  end
end
