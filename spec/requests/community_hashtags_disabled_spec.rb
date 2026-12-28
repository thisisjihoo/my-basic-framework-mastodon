# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 해시태그 기능을 쓰지 않는다(#71).
# 글의 `#단어`는 링크 없이 글자로 남고, 글에 태그가 붙지 않는다.
# 해시태그 API는 목록이면 빈 목록, 나머지는 없는 것(404)으로 본다.
RSpec.describe 'Hashtags disabled' do
  let(:user) { Fabricate(:user) }
  let(:friend) { Fabricate(:user) }
  let(:tag) { Fabricate(:tag, name: 'travel') }
  let(:headers) { headers_for(user) }

  def headers_for(account_user, scopes: 'read write follow')
    { 'Authorization' => "Bearer #{Fabricate(:accessible_access_token, resource_owner_id: account_user.id, scopes: scopes).token}" }
  end

  describe 'posting' do
    it 'keeps #words as plain text and attaches no tags', :aggregate_failures do
      post '/api/v1/statuses', headers: headers, params: { status: '오늘 #travel #여행 다녀옴' }

      expect(response).to have_http_status(200)
      expect(response.parsed_body[:content]).to eq '<p>오늘 #travel #여행 다녀옴</p>'
      expect(response.parsed_body[:tags]).to eq []
      expect(Status.find(response.parsed_body[:id]).tags).to be_empty
      expect(Tag.where(name: %w(travel 여행))).to be_empty
    end
  end

  describe 'older posts and profiles' do
    it 'does not send tags left on posts written before hashtags were removed', :aggregate_failures do
      status = Fabricate(:status, account: user.account, text: '오늘 #travel', visibility: :private)
      status.update!(tags: [tag])

      get "/api/v1/statuses/#{status.id}", headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body[:content]).to eq '<p>오늘 #travel</p>'
      expect(response.parsed_body[:tags]).to eq []
    end

    it 'keeps a fullwidth ＃ as it was written' do
      post '/api/v1/statuses', headers: headers, params: { status: '＃여행 가고 싶다' }

      expect(response.parsed_body[:content]).to eq '<p>＃여행 가고 싶다</p>'
    end

    it 'does not reject posts with a hashtag an admin had disallowed', :aggregate_failures do
      Fabricate(:tag, name: 'banned', usable: false)

      post '/api/v1/statuses', headers: headers, params: { status: '그냥 #banned 글자' }

      expect(response).to have_http_status(200)
      expect(response.parsed_body[:content]).to eq '<p>그냥 #banned 글자</p>'
    end

    it 'does not make tags from profile bios', :aggregate_failures do
      patch '/api/v1/accounts/update_credentials', headers: headers, params: { note: '#여행 좋아함' }

      expect(response).to have_http_status(200)
      expect(user.account.reload.tags).to be_empty
      expect(Tag.find_by(name: '여행')).to be_nil
    end
  end

  describe 'hashtag timeline' do
    it 'is always empty, even for tagged posts the viewer can see', :aggregate_failures do
      user.account.follow!(friend.account)
      status = Fabricate(:status, account: friend.account, text: '#travel', visibility: :private)
      status.update!(tags: [tag])

      get '/api/v1/timelines/tag/travel', headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body).to eq []
    end
  end

  describe 'tag API' do
    it 'still checks the token scope first' do
      post '/api/v1/tags/travel/follow', headers: headers_for(user, scopes: 'read')

      expect(response).to have_http_status(403)
    end

    it 'does not show, follow or feature tags', :aggregate_failures do
      tag

      get '/api/v1/tags/travel', headers: headers
      expect(response).to have_http_status(404)

      post '/api/v1/tags/travel/follow', headers: headers
      expect(response).to have_http_status(404)

      post '/api/v1/tags/newtag/feature', headers: headers
      expect(response).to have_http_status(404)

      expect(TagFollow.count).to eq 0
      expect(FeaturedTag.count).to eq 0
      expect(Tag.find_by(name: 'newtag')).to be_nil
    end
  end

  describe 'followed and featured tags' do
    before do
      TagFollow.create!(account: user.account, tag: tag)
      FeaturedTag.create!(account: user.account, tag: tag)
    end

    it 'returns empty lists', :aggregate_failures do
      get '/api/v1/followed_tags', headers: headers
      expect(response).to have_http_status(200)
      expect(response.parsed_body).to eq []

      get '/api/v1/featured_tags', headers: headers
      expect(response).to have_http_status(200)
      expect(response.parsed_body).to eq []

      get '/api/v1/featured_tags/suggestions', headers: headers
      expect(response).to have_http_status(200)
      expect(response.parsed_body).to eq []

      get "/api/v1/accounts/#{user.account.id}/featured_tags", headers: headers
      expect(response).to have_http_status(200)
      expect(response.parsed_body).to eq []
    end

    it 'does not add or remove featured tags', :aggregate_failures do
      expect { post '/api/v1/featured_tags', headers: headers, params: { name: 'another' } }
        .to_not change(FeaturedTag, :count)
      expect(response).to have_http_status(404)

      delete "/api/v1/featured_tags/#{FeaturedTag.first.id}", headers: headers
      expect(response).to have_http_status(404)
      expect(FeaturedTag.count).to eq 1
    end
  end

  describe 'search' do
    it 'returns no hashtags', :aggregate_failures do
      tag

      get '/api/v2/search', headers: headers, params: { q: '#travel', type: 'hashtags' }

      expect(response).to have_http_status(200)
      expect(response.parsed_body[:hashtags]).to eq []
    end
  end

  describe 'web pages' do
    it 'asks guests to sign in before anything else' do
      get '/settings/featured_tags'

      expect(response).to redirect_to(new_user_session_path)
    end

    context 'with limited federation mode' do
      before { allow(Rails.configuration.x.mastodon).to receive(:limited_federation_mode).and_return(true) }

      it 'asks guests to sign in on a hashtag page' do
        get '/tags/travel'

        expect(response).to redirect_to(new_user_session_path)
      end
    end

    context 'when signed in' do
      before { sign_in user }

      it 'has no hashtag page or featured tag settings', :aggregate_failures do
        tag

        get '/tags/travel'
        expect(response).to have_http_status(404)

        get '/settings/featured_tags'
        expect(response).to have_http_status(404)

        post '/settings/featured_tags', params: { featured_tag: { name: 'another' } }
        expect(response).to have_http_status(404)
        expect(FeaturedTag.count).to eq 0
      end
    end
  end
end
