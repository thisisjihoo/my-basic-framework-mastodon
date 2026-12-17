# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Scheduled Statuses' do
  include_context 'with API authentication'

  describe 'GET /api/v1/scheduled_statuses' do
    context 'when not authorized' do
      it 'returns http unauthorized' do
        get api_v1_scheduled_statuses_path

        expect(response)
          .to have_http_status(401)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'with wrong scope' do
      before do
        get api_v1_scheduled_statuses_path, headers: headers
      end

      it_behaves_like 'forbidden for wrong scope', 'write write:statuses'
    end

    context 'with an application token' do
      let(:token) { Fabricate(:accessible_access_token, resource_owner_id: nil, scopes: 'read:statuses') }

      it 'returns http unprocessable entity' do
        get api_v1_scheduled_statuses_path, headers: headers

        expect(response)
          .to have_http_status(422)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'with correct scope' do
      let(:scopes) { 'read:statuses' }

      context 'without scheduled statuses' do
        it 'returns http success without json' do
          get api_v1_scheduled_statuses_path, headers: headers

          expect(response)
            .to have_http_status(200)
          expect(response.content_type)
            .to start_with('application/json')

          expect(response.parsed_body)
            .to_not be_present
        end
      end

      context 'with scheduled statuses' do
        let!(:scheduled_status) { Fabricate(:scheduled_status, account: user.account) }

        it 'returns http success and status json' do
          get api_v1_scheduled_statuses_path, headers: headers

          expect(response)
            .to have_http_status(200)
          expect(response.content_type)
            .to start_with('application/json')

          expect(response.parsed_body)
            .to be_present
            .and have_attributes(
              first: include(id: scheduled_status.id.to_s)
            )
        end
      end
    end
  end

  describe 'PUT /api/v1/scheduled_statuses/:id' do
    let(:scopes) { 'write:statuses' }
    let(:scheduled_at) { 2.days.from_now.change(usec: 0) }

    it 'changes the time' do
      scheduled_status = Fabricate(:scheduled_status, account: user.account, params: { text: '**hello**' })

      put api_v1_scheduled_status_path(scheduled_status), headers: headers, params: { scheduled_at: scheduled_at.iso8601 }

      expect(response).to have_http_status(200)
      expect(response.parsed_body[:content]).to eq '<p><strong>hello</strong></p>'
      expect(scheduled_status.reload.scheduled_at).to eq scheduled_at
    end

    it 'does not allow changing a post of someone else' do
      scheduled_status = Fabricate(:scheduled_status)

      expect { put api_v1_scheduled_status_path(scheduled_status), headers: headers, params: { scheduled_at: scheduled_at.iso8601 } }
        .to_not(change { scheduled_status.reload.scheduled_at })
      expect(response).to have_http_status(404)
    end
  end

  describe 'DELETE /api/v1/scheduled_statuses/:id' do
    let(:scopes) { 'write:statuses' }

    it 'removes only own scheduled posts', :aggregate_failures do
      own = Fabricate(:scheduled_status, account: user.account)
      other = Fabricate(:scheduled_status)

      delete api_v1_scheduled_status_path(own), headers: headers
      expect(response).to have_http_status(200)

      delete api_v1_scheduled_status_path(other), headers: headers
      expect(response).to have_http_status(404)

      expect(ScheduledStatus.ids).to eq [other.id]
    end
  end
end
