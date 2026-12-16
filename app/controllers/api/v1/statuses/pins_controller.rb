# frozen_string_literal: true

class Api::V1::Statuses::PinsController < Api::V1::Statuses::BaseController
  before_action -> { doorkeeper_authorize! :write, :'write:accounts' }
  before_action :require_user!

  def create
    replace_pin!
    render json: @status, serializer: REST::StatusSerializer
  end

  def destroy
    pin = StatusPin.find_by(account: current_account, status: @status)

    if pin
      pin.destroy!
      distribute_remove_activity!(@status)
    end

    render json: @status, serializer: REST::StatusSerializer
  end

  private

  # 커뮤 서버: 고정 글은 1개라서, 새로 고정하면 예전 고정 글을 푼다.
  # 새 글을 고정할 수 없으면(남의 글, 다이렉트 등) 예전 고정 글은 그대로 남는다.
  # 동시에 눌러도 2개가 되지 않도록 계정을 잠근다.
  # 바뀌었는지는 헤더로 알려 준다(화면 안내 문구용).
  def replace_pin!
    replaced = []
    already_pinned = false

    current_account.with_lock do
      already_pinned = StatusPin.exists?(account: current_account, status: @status)
      replaced = current_account.status_pins.where.not(status_id: @status.id).includes(:status).to_a
      replaced.each(&:destroy!)
      StatusPin.create!(account: current_account, status: @status) unless already_pinned
    end

    response.headers['X-Pin-Replaced'] = 'true' if replaced.any?
    replaced.filter_map(&:status).each { |status| distribute_remove_activity!(status) }
    distribute_add_activity! unless already_pinned
  end

  def distribute_add_activity!
    json = ActiveModelSerializers::SerializableResource.new(
      @status,
      serializer: ActivityPub::AddNoteSerializer,
      adapter: ActivityPub::Adapter
    ).as_json

    ActivityPub::RawDistributionWorker.perform_async(json.to_json, current_account.id)
  end

  def distribute_remove_activity!(status)
    json = ActiveModelSerializers::SerializableResource.new(
      status,
      serializer: ActivityPub::RemoveNoteSerializer,
      adapter: ActivityPub::Adapter
    ).as_json

    ActivityPub::RawDistributionWorker.perform_async(json.to_json, current_account.id)
  end
end
