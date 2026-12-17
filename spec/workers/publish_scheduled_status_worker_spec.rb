# frozen_string_literal: true

require 'rails_helper'

RSpec.describe PublishScheduledStatusWorker do
  subject { described_class.new }

  let(:account) { Fabricate(:user).account }
  let(:params) { { text: 'Hello world, future!' } }
  let(:scheduled_status) { Fabricate(:scheduled_status, account: account, params: params) }

  describe 'perform' do
    context 'when the time has come' do
      before do
        scheduled_status
        travel_to scheduled_status.scheduled_at + 1.second
      end

      context 'when the account is not disabled' do
        let(:params) { { text: 'Hello world, future!', quoted_status_id: Fabricate(:status, account: account).id } }

        it 'creates a status and removes scheduled record' do
          subject.perform(scheduled_status.id)

          expect(account.statuses.first.text).to eq 'Hello world, future!'
          expect(account.statuses.first.quote).to_not be_nil

          expect(ScheduledStatus.find_by(id: scheduled_status.id)).to be_nil
        end
      end

      context 'when the account is disabled' do
        let(:account) { Fabricate(:account, user: Fabricate(:user, disabled: true)) }

        it 'does not create a status and removes scheduled record' do
          subject.perform(scheduled_status.id)

          expect(Status.count).to eq 0

          expect(ScheduledStatus.find_by(id: scheduled_status.id)).to be_nil
        end
      end

      context 'when the application was removed' do
        let(:params) { { text: 'Hello world, future!', application_id: 0 } }

        it 'still creates a status' do
          expect { subject.perform(scheduled_status.id) }
            .to change(account.statuses, :count).by(1)
        end
      end

      context 'when replying to another post' do
        let(:thread) { Fabricate(:status) }
        let(:params) { { text: 'Hello world, future!', in_reply_to_id: thread.id } }

        it 'creates a reply' do
          subject.perform(scheduled_status.id)

          expect(account.statuses.first.thread).to eq thread
        end

        it 'keeps the scheduled record when the post was deleted' do
          thread.discard

          expect { subject.perform(scheduled_status.id) }
            .to_not change(account.statuses, :count)
          expect(ScheduledStatus.find_by(id: scheduled_status.id)).to be_present
        end

        it 'keeps the scheduled record when the author has blocked the account' do
          thread.account.block!(account)

          expect { subject.perform(scheduled_status.id) }
            .to_not change(account.statuses, :count)
          expect(ScheduledStatus.find_by(id: scheduled_status.id)).to be_present
        end
      end

      context 'when quoting a post that is no longer visible' do
        let(:quoted_status) { Fabricate(:status) }
        let(:params) { { text: 'Hello world, future!', quoted_status_id: quoted_status.id } }

        it 'keeps the scheduled record' do
          quoted_status.update!(visibility: :private)

          expect { subject.perform(scheduled_status.id) }
            .to_not change(account.statuses, :count)
          expect(ScheduledStatus.find_by(id: scheduled_status.id)).to be_present
        end
      end
    end

    context 'when the time was moved later after the job was queued' do
      it 'does not create a status and keeps the scheduled record' do
        subject.perform(scheduled_status.id)

        expect(Status.count).to eq 0
        expect(ScheduledStatus.find_by(id: scheduled_status.id)).to be_present
      end
    end
  end
end
