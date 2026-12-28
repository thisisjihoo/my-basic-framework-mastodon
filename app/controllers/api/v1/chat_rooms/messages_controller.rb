# frozen_string_literal: true

# 커뮤 서버: 채팅방 메시지 읽기·보내기. 참여자인지(또는 열람 권한자인지) 서버에서 확인한다.
class Api::V1::ChatRooms::MessagesController < Api::BaseController
  before_action -> { doorkeeper_authorize! :read, :'read:statuses' }, only: [:index]
  before_action -> { doorkeeper_authorize! :write, :'write:statuses' }, only: [:create]
  before_action :require_user!
  before_action :set_room

  DEFAULT_LIMIT = 40

  after_action :insert_pagination_headers, only: :index

  def index
    @messages = @room.messages
      .where.not(account_id: ChatRoomsHelper.hidden_account_ids(current_account))
      .includes(:account, mentions: :account)
      .to_a_paginated_by_id(limit_param(DEFAULT_LIMIT), params_slice(:max_id, :since_id, :min_id))

    render json: @messages, each_serializer: REST::ChatMessageSerializer, **serializer_options(@messages)
  end

  def create
    status = ChatMessageService.new.call(current_account, @room, params[:text], application: doorkeeper_token&.application)
    render json: status, serializer: REST::ChatMessageSerializer, **serializer_options([status])
  end

  private

  def set_room
    @room = ChatRoom.find(params[:chat_room_id])
    raise ActiveRecord::RecordNotFound unless @room.readable_by?(current_account)
  end

  def serializer_options(messages)
    accts = @room.memberships.includes(:account).to_set { |membership| membership.account.acct.downcase }

    {
      room: @room,
      accts: accts,
      unread_counts: current_user.setting_chat_read_receipts == false ? nil : @room.unread_counts(messages),
    }
  end

  def insert_pagination_headers
    set_pagination_headers(next_path, prev_path)
  end

  def next_path
    api_v1_chat_room_messages_url(@room, max_id: @messages.last.id) if @messages.size == limit_param(DEFAULT_LIMIT)
  end

  def prev_path
    api_v1_chat_room_messages_url(@room, min_id: @messages.first.id) if @messages.any?
  end
end
