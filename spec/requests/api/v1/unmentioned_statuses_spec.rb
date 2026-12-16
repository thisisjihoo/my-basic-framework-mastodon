# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: "멘션 없는 글"의 기준은 세 곳이 같아야 한다.
# 프로필 게시물 탭, 퍼블릭 탭(일반 사용자: Redis 피드), 퍼블릭 탭(열람 권한자: 데이터베이스).
RSpec.describe 'Unmentioned statuses' do
  let(:author) { Fabricate(:user).account }
  let(:other)  { Fabricate(:user).account }
  let(:reader) { Fabricate(:user).tap { |user| user.account.follow!(author) } }
  let(:holder) do
    Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:view_all_content], position: 100))
  end

  let(:other_post) { Fabricate(:status, account: other) }
  let(:own_post)   { Fabricate(:status, account: author) }

  let!(:quoting_other)      { publish!('남의 글 인용', quoted_status: other_post) }
  let!(:quoting_self)       { publish!('내 글 인용', quoted_status: own_post) }
  let!(:quoting_mentioning) { publish!("@#{other.username} 인용하고 멘션", quoted_status: other_post) }
  let!(:mention_removed)    { publish!("@#{other.username} 곧 지울 멘션").tap { |status| edit!(status, '멘션을 지운 글') } }
  let!(:mention_added)      { publish!('곧 멘션할 글').tap { |status| edit!(status, "@#{other.username} 멘션을 넣은 글") } }
  let!(:direct_silent)      { silent_only!(:direct) }
  let!(:limited_silent)     { silent_only!(:limited) }
  let!(:direct_to_nobody)   { publish!('멘션 없는 다이렉트', visibility: :direct) }

  let(:kept)    { [quoting_other, quoting_self, mention_removed] }
  let(:dropped) { [quoting_mentioning, mention_added, direct_silent, limited_silent, direct_to_nobody] }

  def publish!(text, **options)
    PostStatusService.new.call(author, text: text, visibility: 'public', **options)
  end

  def edit!(status, text)
    UpdateStatusService.new.call(status, author.id, text: text)
  end

  # 멘션이 조용한 것뿐인 글. 본인과 멘션된 사람 모두 볼 수 있는 상태로 만든다.
  def silent_only!(visibility)
    Fabricate(:status, account: author, visibility: visibility).tap do |status|
      [other, reader.account].each { |account| Fabricate(:mention, status: status, account: account, silent: true) }
    end
  end

  def ids_from(path, user, params = {})
    token = Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read:statuses')
    get path, headers: { 'Authorization' => "Bearer #{token.token}" }, params: { limit: 40, **params }

    expect(response).to have_http_status(200)
    response.parsed_body.pluck(:id).map(&:to_i)
  end

  def fill_home_feed(account)
    all = kept + dropped
    redis.zadd(FeedManager.instance.key(:home, account.id), all.map { |status| [status.id, status.id] })
  end

  it '인용하면 조용한 멘션이 생기지만 API의 mentions에는 들어가지 않는다' do
    expect(quoting_other.mentions.pluck(:account_id, :silent)).to eq [[other.id, true]]

    ids_from("/api/v1/accounts/#{author.id}/statuses", author.user)
    by_id = response.parsed_body.index_by { |status| status[:id].to_i }

    expect(by_id[quoting_other.id][:mentions]).to be_empty
    expect(by_id[mention_removed.id][:mentions]).to be_empty
    expect(by_id[quoting_mentioning.id][:mentions].pluck(:id)).to eq [other.id.to_s]
  end

  it '프로필 게시물 탭: 본인·팔로워·열람 권한자 모두 같은 기준이다' do
    [author.user, reader, holder].each do |user|
      ids = ids_from("/api/v1/accounts/#{author.id}/statuses", user, exclude_mentions: true)

      expect(ids).to include(*kept.map(&:id))
      expect(ids & dropped.map(&:id)).to be_empty
    end
  end

  it '퍼블릭 탭(일반 사용자의 Redis 피드)도 같은 기준이고 최신순이다' do
    fill_home_feed(reader.account)

    expect(ids_from('/api/v1/timelines/home', reader, exclude_mentions: true)).to eq kept.map(&:id).sort.reverse
  end

  it '퍼블릭 탭(열람 권한자의 데이터베이스 피드)도 같은 기준이다' do
    ids = ids_from('/api/v1/timelines/home', holder, exclude_mentions: true)

    expect(ids).to include(*kept.map(&:id))
    expect(ids & dropped.map(&:id)).to be_empty
  end

  it '부스트는 원글의 멘션으로 판단한다' do
    boost_quoting    = Fabricate(:status, account: author, reblog: Fabricate(:status, account: other).tap { |status| Fabricate(:mention, status: status, account: author, silent: true) })
    boost_mentioning = Fabricate(:status, account: author, reblog: quoting_mentioning)

    ids = ids_from("/api/v1/accounts/#{author.id}/statuses", reader, exclude_mentions: true)

    expect(ids).to include(boost_quoting.id)
    expect(ids).to_not include(boost_mentioning.id)
  end
end
