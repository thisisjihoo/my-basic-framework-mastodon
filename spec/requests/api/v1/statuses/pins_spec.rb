# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Pins' do
  let(:user)    { Fabricate(:user) }
  let(:scopes)  { 'write:accounts' }
  let(:token)   { Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes) }
  let(:headers) { { 'Authorization' => "Bearer #{token.token}" } }

  describe 'POST /api/v1/statuses/:status_id/pin' do
    subject do
      post "/api/v1/statuses/#{status.id}/pin", headers: headers
    end

    let(:status) { Fabricate(:status, account: user.account) }

    it_behaves_like 'forbidden for wrong scope', 'read read:accounts'

    context 'when the status is public' do
      it 'pins the status successfully and returns updated json', :aggregate_failures do
        subject

        expect(response).to have_http_status(200)
        expect(response.content_type)
          .to start_with('application/json')
        expect(user.account.pinned?(status)).to be true

        expect(response.parsed_body).to match(
          a_hash_including(id: status.id.to_s, pinned: true)
        )
        expect(response.headers['X-Pin-Replaced']).to be_nil
        expect(ActivityPub::RawDistributionWorker)
          .to have_enqueued_sidekiq_job(match_json_values(type: 'Add'), user.account.id)
      end
    end

    context 'when the status is private' do
      let(:status) { Fabricate(:status, account: user.account, visibility: :private) }

      it 'pins the status successfully', :aggregate_failures do
        subject

        expect(response).to have_http_status(200)
        expect(response.content_type)
          .to start_with('application/json')
        expect(user.account.pinned?(status)).to be true
      end
    end

    context 'when the status belongs to somebody else' do
      let(:status) { Fabricate(:status) }

      it 'returns http unprocessable entity' do
        subject

        expect(response).to have_http_status(422)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    # 커뮤 서버: 고정 글은 1개. 새로 고정하면 예전 고정 글과 바뀐다.
    context 'when another status is already pinned' do
      let!(:old_pin) { Fabricate(:status_pin, account: user.account) }

      it 'replaces the pinned status', :aggregate_failures do
        subject

        expect(response).to have_http_status(200)
        expect(response.headers['X-Pin-Replaced']).to eq 'true'
        expect(user.account.status_pins.pluck(:status_id)).to eq [status.id]
        expect(ActivityPub::RawDistributionWorker)
          .to have_enqueued_sidekiq_job(match_json_values(type: 'Remove', object: ActivityPub::TagManager.instance.uri_for(old_pin.status)), user.account.id)
      end

      context 'when the new status cannot be pinned' do
        let(:status) { Fabricate(:status, account: user.account, visibility: :direct) }

        it 'keeps the old pinned status', :aggregate_failures do
          subject

          expect(response).to have_http_status(422)
          expect(user.account.status_pins.pluck(:status_id)).to eq [old_pin.status_id]
        end
      end
    end

    context 'when the status is already pinned' do
      before { Fabricate(:status_pin, status: status, account: user.account) }

      it 'keeps it pinned', :aggregate_failures do
        subject

        expect(response).to have_http_status(200)
        expect(response.parsed_body).to include(pinned: true)
        expect(user.account.status_pins.pluck(:status_id)).to eq [status.id]
      end

      # 고정 글이 5개까지 되던 때에 고정한 글이 남아 있는 경우
      it 'unpins the other pinned statuses', :aggregate_failures do
        stub_const('StatusPinValidator::PIN_LIMIT', 2)
        Fabricate(:status_pin, account: user.account)

        subject

        expect(response).to have_http_status(200)
        expect(user.account.status_pins.pluck(:status_id)).to eq [status.id]
      end
    end

    context 'when the status does not exist' do
      it 'returns http not found' do
        post '/api/v1/statuses/-1/pin', headers: headers

        expect(response).to have_http_status(404)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'without an authorization header' do
      let(:headers) { {} }

      it 'returns http unauthorized' do
        subject

        expect(response).to have_http_status(401)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end
  end

  describe 'POST /api/v1/statuses/:status_id/unpin' do
    subject do
      post "/api/v1/statuses/#{status.id}/unpin", headers: headers
    end

    let(:status) { Fabricate(:status, account: user.account) }

    context 'when the status is pinned' do
      before do
        Fabricate(:status_pin, status: status, account: user.account)
      end

      it 'unpins the status successfully and includes updated json', :aggregate_failures do
        subject

        expect(response).to have_http_status(200)
        expect(response.content_type)
          .to start_with('application/json')
        expect(user.account.pinned?(status)).to be false

        expect(response.parsed_body).to match(
          a_hash_including(id: status.id.to_s, pinned: false)
        )
        expect(ActivityPub::RawDistributionWorker)
          .to have_enqueued_sidekiq_job(match_json_values(type: 'Remove'), user.account.id)
      end
    end

    context 'when the status is not pinned' do
      it 'returns http success' do
        subject

        expect(response).to have_http_status(200)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'when the status does not exist' do
      it 'returns http not found' do
        post '/api/v1/statuses/-1/unpin', headers: headers

        expect(response).to have_http_status(404)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'without an authorization header' do
      let(:headers) { {} }

      it 'returns http unauthorized' do
        subject

        expect(response).to have_http_status(401)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end
  end
end
