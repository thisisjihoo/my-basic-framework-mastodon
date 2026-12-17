# frozen_string_literal: true

class StatusPinValidator < ActiveModel::Validator
  # 커뮤 서버: 고정 글은 1개(공식 5개). 새로 고정하면 예전 고정 글을 먼저 푼다(PinsController).
  # 이미 저장된 고정 글을 다시 검사해도 걸리지 않게 자기 자신은 빼고 센다.
  PIN_LIMIT = 1

  def validate(pin)
    pin.errors.add(:base, I18n.t('statuses.pin_errors.reblog')) if pin.status.reblog?
    pin.errors.add(:base, I18n.t('statuses.pin_errors.ownership')) if pin.account_id != pin.status.account_id
    pin.errors.add(:base, I18n.t('statuses.pin_errors.direct')) if pin.status.direct_visibility? || pin.status.limited_visibility?
    pin.errors.add(:base, I18n.t('statuses.pin_errors.limit')) if pin.account.local? && pin.account.status_pins.where.not(id: pin.id).count >= PIN_LIMIT
  end
end
