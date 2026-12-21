# frozen_string_literal: true

# 커뮤 서버: 채팅방 목록·만들기·읽음·나가기.
# 방을 볼 수 있는 사람은 지금 남아 있는 참여자와 모든 글 열람 권한자(운영 계정 포함)뿐이다. 나머지에게는 없는 방처럼 404를 준다.
class Api::V1::ChatRoomsController < Api::BaseController
  before_action -> { doorkeeper_authorize! :read, :'read:statuses' }, only: [:index, :show, :unread_count]
  before_action -> { doorkeeper_authorize! :write, :'write:statuses' }, except: [:index, :show, :unread_count]
  before_action :require_user!
  before_action :set_room, only: [:show, :read, :leave]

  LIMIT = 200

  def index
    rooms = all_rooms? ? listed_rooms : my_rooms
    rooms = rooms.includes(:views, memberships: :account, active_memberships: { account: [:account_stat, :user] }).order(Arel.sql('COALESCE(chat_rooms.last_message_at, chat_rooms.created_at) DESC')).limit(LIMIT).to_a
    render json: rooms, each_serializer: REST::ChatRoomSerializer, hidden_account_ids: hidden_account_ids, last_statuses: last_statuses_for(rooms)
  end

  def show
    render json: @room, serializer: REST::ChatRoomSerializer, hidden_account_ids: hidden_account_ids
  end

  def create
    room = ChatRoomCreationService.new.call(current_account, params[:account_ids], name: params[:name])
    render json: room, serializer: REST::ChatRoomSerializer, hidden_account_ids: hidden_account_ids
  end

  # 화면이 보여 준 마지막 메시지(last_read_id)까지 읽음. 없으면 방의 마지막 메시지까지.
  # 화면이 불러온 뒤에 온 메시지를 읽은 것으로 치지 않으려고 둘 중 작은 쪽을 쓴다.
  # 참여자가 아니면(운영 열람) 참여자의 읽음은 남기지 않고, 내 배지용 열람 기록만 남긴다.
  def read
    membership = @room.active_memberships.find_by(account_id: current_account.id)
    last_id    = @room.messages.maximum(:id)
    last_id    = [last_id, params[:last_read_id].to_i].min if last_id && params[:last_read_id].present?

    if last_id.nil?
      # 메시지가 없으면 남길 것이 없다
    elsif membership
      if (membership.last_read_status_id || 0) < last_id
        membership.update!(last_read_status_id: last_id)
        @room.broadcast!
      end
    else
      view = ChatRoomView.find_or_create_by!(chat_room: @room, account: current_account)
      view.update!(last_seen_status_id: last_id) if (view.last_seen_status_id || 0) < last_id
    end

    render_empty
  end

  # 나가면 그 방을 더 읽지도 쓰지도 못한다. 이 방의 멘션 알림과 공식 대화 목록 항목도 지운다.
  def leave
    membership = @room.active_memberships.find_by(account_id: current_account.id)
    raise ActiveRecord::RecordNotFound if membership.nil?

    ApplicationRecord.transaction do
      membership.update!(left_at: Time.now.utc)
      mention_ids = Mention.where(account_id: current_account.id, status_id: @room.messages.select(:id)).pluck(:id)
      current_account.notifications.where(activity_type: 'Mention', activity_id: mention_ids).delete_all if mention_ids.any?
      AccountConversation.where(account_id: current_account.id, conversation_id: @room.conversation_id).destroy_all
    end

    @room.broadcast!(@room.active_memberships.pluck(:account_id) + CommunityOperator.view_all_account_ids + [current_account.id])
    render_empty
  end

  # 왼쪽 메뉴 채팅 배지: 안 읽은 메시지가 있는 방 수(운영 계정·열람 권한자는 참여하지 않은 방도 센다)
  def unread_count
    render json: { count: ChatRoom.unread_ids_for(current_account).size }
  end

  private

  def set_room
    @room = ChatRoom.find(params[:id])
    raise ActiveRecord::RecordNotFound unless @room.readable_by?(current_account)
  end

  def all_rooms?
    truthy_param?(:all) && CommunityOperator.view_all?(current_account)
  end

  # 운영 "전체" 탭. 메시지가 없는 빈 방은 만든 사람이 운영 계정 자신일 때만 보인다.
  # (메뉴의 "님과 채팅"을 눌러 보기만 한 방이 목록을 채우지 않게)
  def listed_rooms
    ChatRoom.where('chat_rooms.last_message_at IS NOT NULL OR chat_rooms.account_id = ?', current_account.id)
  end

  # 내가 참여 중인 방. 메시지가 없는 방은 만든 사람에게만 보인다.
  def my_rooms
    ChatRoom.where(id: ChatMembership.active.where(account_id: current_account.id).select(:chat_room_id))
      .where('chat_rooms.last_message_at IS NOT NULL OR chat_rooms.account_id = ?', current_account.id)
  end

  def hidden_account_ids
    @hidden_account_ids ||= ChatRoomsHelper.hidden_account_ids(current_account)
  end

  # 방마다 마지막 메시지를 한 번에 불러온다(방마다 따로 묻지 않도록).
  # @return [Hash{Integer => Status}] 대화 ID => 마지막 메시지
  def last_statuses_for(rooms)
    Status.where(conversation_id: rooms.map(&:conversation_id), visibility: :direct)
      .where.not(account_id: hidden_account_ids)
      .reorder(Arel.sql('statuses.conversation_id, statuses.id DESC'))
      .select('DISTINCT ON (statuses.conversation_id) statuses.*')
      .includes(mentions: :account)
      .index_by(&:conversation_id)
  end
end
