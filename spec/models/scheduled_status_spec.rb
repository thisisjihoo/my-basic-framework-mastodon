# frozen_string_literal: true

require 'rails_helper'

RSpec.describe ScheduledStatus do
  let(:account) { Fabricate(:account) }

  describe 'validations' do
    context 'when scheduled_at is less than minimum offset' do
      subject { Fabricate.build(:scheduled_status, scheduled_at: 4.minutes.from_now, account: account) }

      it 'is not valid', :aggregate_failures do
        expect(subject).to_not be_valid
        expect(subject.errors[:scheduled_at]).to include(I18n.t('scheduled_statuses.too_soon'))
      end
    end

    context 'when scheduled_at is missing' do
      subject { Fabricate.build(:scheduled_status, scheduled_at: nil, account: account) }

      it 'is not valid' do
        expect(subject).to_not be_valid
      end
    end

    context 'when account has reached total limit' do
      subject { Fabricate.build(:scheduled_status, account: account) }

      before do
        allow(account.scheduled_statuses).to receive(:count).and_return(described_class::TOTAL_LIMIT)
      end

      it 'is not valid', :aggregate_failures do
        expect(subject).to_not be_valid
        expect(subject.errors[:base]).to include(I18n.t('scheduled_statuses.over_total_limit', limit: ScheduledStatus::TOTAL_LIMIT))
      end
    end

    context 'when account has reached daily limit' do
      subject { Fabricate.build(:scheduled_status, account: account, scheduled_at: base_time + 10.minutes) }

      let(:base_time) { Time.current.change(hour: 12) }

      before do
        stub_const('ScheduledStatus::DAILY_LIMIT', 3)

        travel_to base_time do
          Fabricate.times(ScheduledStatus::DAILY_LIMIT, :scheduled_status, account: account, scheduled_at: base_time + 1.hour)
        end
      end

      it 'is not valid', :aggregate_failures do
        expect(subject).to_not be_valid
        expect(subject.errors[:base]).to include(I18n.t('scheduled_statuses.over_daily_limit', limit: ScheduledStatus::DAILY_LIMIT))
      end

      it 'still allows changing the time of an existing one' do
        existing = account.scheduled_statuses.first

        travel_to base_time do
          existing.scheduled_at = base_time + 2.hours
          expect(existing).to be_valid
        end
      end

      it 'counts days in Korean time', :aggregate_failures do
        # 한국 시간으로 같은 날 21:00(= 12:00 UTC)에 이미 가득 찼다.
        travel_to base_time - 1.day do
          same_korean_day = Fabricate.build(:scheduled_status, account: account, scheduled_at: base_time - 11.hours)
          next_korean_day = Fabricate.build(:scheduled_status, account: account, scheduled_at: base_time + 4.hours)

          expect(same_korean_day).to_not be_valid
          expect(next_korean_day).to be_valid
        end
      end
    end
  end
end
