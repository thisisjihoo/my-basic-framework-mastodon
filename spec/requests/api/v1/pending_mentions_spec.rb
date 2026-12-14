# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Pending mentions' do
  include_context 'with API authentication', oauth_scopes: 'read:statuses'

  let(:me) { user.account }
  let(:alice) { Fabricate(:account) }
  let(:bob) { Fabricate(:account) }

  def mention_me(author, **attributes)
    Fabricate(:status, account: author, **attributes).tap do |status|
      Fabricate(:mention, status: status, account: me)
    end
  end

  describe 'GET /api/v1/pending_mentions' do
    subject do
      get '/api/v1/pending_mentions', headers: headers, params: params
    end

    let(:params) { {} }

    it_behaves_like 'forbidden for wrong scope', 'write write:statuses'

    it 'returns statuses mentioning me, newest first' do
      older = mention_me(alice)
      newer = mention_me(bob)
      Fabricate(:status, account: alice)

      subject

      expect(response).to have_http_status(200)
      expect(response.content_type).to start_with('application/json')
      expect(response.parsed_body.pluck(:id)).to eq [newer.id.to_s, older.id.to_s]
    end

    it 'excludes statuses by suspended accounts' do
      kept = mention_me(alice)
      mention_me(bob)
      bob.suspend!

      subject

      expect(response.parsed_body.pluck(:id)).to eq [kept.id.to_s]
    end

    it 'excludes statuses I favourited or replied to' do
      pending_one = mention_me(alice)
      favourited = mention_me(alice)
      replied = mention_me(bob)
      Fabricate(:favourite, account: me, status: favourited)
      Fabricate(:status, account: me, thread: replied)

      subject

      expect(response.parsed_body.pluck(:id)).to eq [pending_one.id.to_s]
    end

    it 'is not affected by favourites or replies of other people' do
      pending_one = mention_me(alice)
      Fabricate(:favourite, account: bob, status: pending_one)
      Fabricate(:status, account: bob, thread: pending_one)

      subject

      expect(response.parsed_body.pluck(:id)).to eq [pending_one.id.to_s]
    end

    it 'excludes my own statuses, silent mentions and deleted statuses' do
      pending_one = mention_me(alice)
      mention_me(me)
      silent = Fabricate(:status, account: alice)
      Fabricate(:mention, status: silent, account: me, silent: true)
      mention_me(bob).discard

      subject

      expect(response.parsed_body.pluck(:id)).to eq [pending_one.id.to_s]
    end

    it 'excludes statuses from accounts I blocked or muted' do
      pending_one = mention_me(alice)
      blocked = Fabricate(:account)
      muted = Fabricate(:account)
      mention_me(blocked)
      mention_me(muted)
      me.block!(blocked)
      me.mute!(muted)

      subject

      expect(response.parsed_body.pluck(:id)).to eq [pending_one.id.to_s]
    end

    context 'with limit param' do
      let(:params) { { limit: 1 } }

      it 'paginates by status id' do
        older = mention_me(alice)
        newer = mention_me(bob)

        subject

        expect(response.parsed_body.pluck(:id)).to eq [newer.id.to_s]
        expect(response)
          .to include_pagination_headers(
            prev: api_v1_pending_mentions_url(limit: 1, min_id: newer.id),
            next: api_v1_pending_mentions_url(limit: 1, max_id: newer.id)
          )

        get '/api/v1/pending_mentions', headers: headers, params: { limit: 1, max_id: newer.id }

        expect(response.parsed_body.pluck(:id)).to eq [older.id.to_s]
      end
    end

    context 'without the authorization header' do
      let(:headers) { {} }

      it 'returns http unauthorized' do
        subject

        expect(response).to have_http_status(401)
      end
    end
  end
end
