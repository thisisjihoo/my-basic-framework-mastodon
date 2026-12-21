# frozen_string_literal: true

# 커뮤 서버: 새 채팅방.
# 한 명을 고르면 그 사람과의 1:1 방으로 간다(둘 다 남아 있는 방이 없으면 빈 방을 새로 만든다).
# 두 명 이상을 고르면 단체 방을 새로 만든다. 단체 방은 이름을 정할 수 있다(비우면 참여자 이름으로 보인다).
class ChatRoomCreationService < BaseService
  include Redisable
  include Lockable

  def call(account, account_ids, name: nil)
    @account  = account
    @accounts = load_accounts(account_ids)
    name      = name.to_s.squish.presence

    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.name_too_long', count: ChatRoom::NAME_LIMIT) if name && name.length > ChatRoom::NAME_LIMIT

    raise Mastodon::ValidationError, I18n.t('chat_rooms.errors.no_participants') if @accounts.empty?

    if @accounts.size == 1
      direct_room(@accounts.first)
    else
      ChatRoom.start!(account, @accounts, group: true, name: name)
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

  # 두 사람이 거의 동시에 서로를 골라도 1:1 방이 둘 생기지 않게 둘의 번호로 잠근다.
  def direct_room(target)
    with_redis_lock("chat_room:direct:#{[@account.id, target.id].sort.join(':')}") do
      existing_direct_room(target) || ChatRoom.start!(@account, [target], group: false)
    end
  end

  def existing_direct_room(target)
    mine   = ChatMembership.active.where(account_id: @account.id).select(:chat_room_id)
    theirs = ChatMembership.active.where(account_id: target.id).select(:chat_room_id)

    ChatRoom.where(group: false, id: mine).where(id: theirs).order(id: :desc).first
  end
end
