# frozen_string_literal: true

# == Schema Information
#
# Table name: scheduled_statuses
#
#  id           :bigint(8)        not null, primary key
#  params       :jsonb
#  scheduled_at :datetime
#  account_id   :bigint(8)        not null
#

class ScheduledStatus < ApplicationRecord
  include Paginable

  TOTAL_LIMIT = 300
  DAILY_LIMIT = 25
  MINIMUM_OFFSET = 5.minutes.freeze

  # 하루 개수는 화면에 보이는 시각과 같은 한국 날짜로 센다.
  DAILY_LIMIT_TIME_ZONE = 'Asia/Seoul'

  belongs_to :account, inverse_of: :scheduled_statuses
  has_many :media_attachments, inverse_of: :scheduled_status, dependent: :nullify

  validate :validate_future_date
  validate :validate_total_limit, on: :create
  validate :validate_daily_limit

  private

  def validate_future_date
    errors.add(:scheduled_at, I18n.t('scheduled_statuses.too_soon')) if scheduled_at.nil? || scheduled_at <= Time.now.utc + MINIMUM_OFFSET
  end

  def validate_total_limit
    errors.add(:base, I18n.t('scheduled_statuses.over_total_limit', limit: TOTAL_LIMIT)) if account.scheduled_statuses.count >= TOTAL_LIMIT
  end

  def validate_daily_limit
    return if scheduled_at.nil?

    # 시간만 바꿀 때 자기 자신은 세지 않는다.
    same_day = account.scheduled_statuses.where.not(id: id).where(scheduled_at: scheduled_at.in_time_zone(DAILY_LIMIT_TIME_ZONE).all_day)
    errors.add(:base, I18n.t('scheduled_statuses.over_daily_limit', limit: DAILY_LIMIT)) if same_day.count >= DAILY_LIMIT
  end
end
