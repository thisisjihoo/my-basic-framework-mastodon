# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 프로필 "게시물" 탭은 아무도 멘션하지 않은 글만 보여 준다(퍼블릭 탭과 같은 기준).
RSpec.describe 'Account statuses without mentions' do
  let(:viewer)  { Fabricate(:user) }
  let(:author)  { Fabricate(:account, username: 'author') }
  let(:other)   { Fabricate(:account, username: 'other') }
  let(:headers) { headers_for(viewer) }

  let!(:other_post) { post!(901, account: other) }
  let!(:other_mentioning) { post!(902, account: other, mentioned: author) }
  let!(:other_reply) { post!(903, account: other, thread: other_mentioning, mentioned: author) }

  let!(:plain)            { post!(1001) }
  let!(:mentioning)       { post!(1002, mentioned: other) }
  let!(:silent_mention)   { post!(1003).tap { |status| Fabricate(:mention, status: status, account: other, silent: true) } }
  let!(:reply_to_other)   { post!(1004, thread: other_post) }
  let!(:self_thread)      { post!(1005, thread: plain) }
  let!(:boost)            { post!(1006, reblog: other_post) }
  let!(:boost_mentioning) { post!(1007, reblog: other_mentioning) }
  let!(:boost_reply)      { post!(1008, reblog: other_reply) }
  let!(:private_plain)    { post!(1009, visibility: :private) }
  let!(:private_to_viewer) { post!(1010, visibility: :private, mentioned: viewer.account) }
  let!(:direct_to_viewer) { post!(1012, visibility: :direct, mentioned: viewer.account) }

  before { post!(1011, visibility: :direct, mentioned: other) }

  def post!(id, mentioned: nil, **attributes)
    Fabricate(:status, id: id, account: author, **attributes).tap do |status|
      Fabricate(:mention, status: status, account: mentioned) if mentioned
    end
  end

  def headers_for(user)
    token = Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read:statuses')
    { 'Authorization' => "Bearer #{token.token}" }
  end

  def user_with_role(permissions)
    Fabricate(:user, role: Fabricate(:user_role, permissions: permissions, position: 100))
  end

  def fetch_ids(params = {}, as: headers)
    get "/api/v1/accounts/#{author.id}/statuses", headers: as, params: params

    expect(response).to have_http_status(200)
    response.parsed_body.pluck(:id).map(&:to_i)
  end

  describe '거르는 기준' do
    it '멘션한 글과 남에게 단 답글은 빼고, 이어 쓴 글과 멘션 없는 글의 부스트는 남긴다' do
      expect(fetch_ids({ exclude_mentions: true })).to eq [boost.id, self_thread.id, silent_mention.id, plain.id]
    end

    it '답글의 원글이 지워져도 멘션이 없으면 퍼블릭 탭과 같이 남긴다' do
      reply_to_other.update_columns(in_reply_to_id: nil)

      expect(fetch_ids({ exclude_mentions: true })).to include(reply_to_other.id)
    end

    it '매개변수가 없거나 false이면 공식과 같이 모두 돌려준다' do
      everything = [direct_to_viewer, private_to_viewer, boost_reply, boost_mentioning, boost, self_thread, reply_to_other, silent_mention, mentioning, plain].map(&:id)

      expect(fetch_ids).to eq everything
      expect(fetch_ids({ exclude_mentions: false })).to eq everything
    end

    it '다른 매개변수와 함께 쓸 수 있다' do
      media = post!(1020)
      media_mentioning = post!(1021, mentioned: other)
      [media, media_mentioning].each { |status| Fabricate.times(2, :media_attachment, account: author, status: status) }
      tag = Fabricate(:tag)
      tagged = post!(1022, tags: [tag])
      post!(1023, tags: [tag], mentioned: other)

      expect(fetch_ids({ exclude_mentions: true, only_media: true })).to eq [media.id]
      expect(fetch_ids({ exclude_mentions: true, tagged: tag.name })).to eq [tagged.id]
      expect(fetch_ids({ exclude_mentions: true, exclude_reblogs: true, exclude_replies: true })).to eq [tagged.id, media.id, self_thread.id, silent_mention.id, plain.id]
    end

    it '고정 글만 볼 때도 같은 기준을 쓴다' do
      Fabricate(:status_pin, account: author, status: plain)

      expect(fetch_ids({ exclude_mentions: true, pinned: true })).to eq [plain.id]
    end
  end

  describe '보는 사람별 범위' do
    let(:public_posts) { [boost.id, self_thread.id, silent_mention.id, plain.id] }

    # 어떤 사람이 보든, 거른 결과는 거르지 않은 결과에서 글을 빼기만 한 것이어야 한다.
    def expect_only_narrowed(as:)
      all = fetch_ids({ limit: 40 }, as: as)
      filtered = fetch_ids({ limit: 40, exclude_mentions: true }, as: as)

      expect(filtered - all).to be_empty
      expect(filtered).to eq filtered.uniq
      filtered
    end

    it '팔로우하지 않은 사람에게 팔로워 전용 글을 보여 주지 않는다' do
      expect(expect_only_narrowed(as: headers)).to eq public_posts
    end

    it '로그인하지 않은 사람도 공개 글만 본다' do
      expect(expect_only_narrowed(as: {})).to eq public_posts
    end

    it '팔로워는 팔로워 전용 글까지 본다' do
      viewer.account.follow!(author)

      expect(expect_only_narrowed(as: headers)).to eq [private_plain.id, *public_posts]
    end

    it '차단당한 사람은 아무것도 보지 못한다' do
      author.block!(viewer.account)

      expect(expect_only_narrowed(as: headers)).to be_empty
    end

    it '본인은 자기 글을 모두 본다' do
      expect(expect_only_narrowed(as: headers_for(author.user || Fabricate(:user, account: author)))).to eq [private_plain.id, *public_posts]
    end

    it '열람 권한자는 팔로우 없이 보고, 차단당하면 보지 못한다' do
      holder = user_with_role(UserRole::FLAGS[:view_all_content])
      expect(expect_only_narrowed(as: headers_for(holder))).to eq [private_plain.id, *public_posts]

      author.block!(holder.account)
      expect(expect_only_narrowed(as: headers_for(holder))).to be_empty
    end

    it '소유자는 차단당해도 본다' do
      owner = user_with_role(UserRole::FLAGS[:administrator])
      author.block!(owner.account)

      expect(expect_only_narrowed(as: headers_for(owner))).to eq [private_plain.id, *public_posts]
    end

    it '내가 차단한 사람의 글을 부스트한 것은 계속 빠진다' do
      viewer.account.block!(other)

      expect(expect_only_narrowed(as: headers)).to eq [self_thread.id, silent_mention.id, plain.id]
    end
  end

  describe '페이지 넘김' do
    it '중간에 멘션한 글이 많아도 끊기거나 겹치지 않고 끝까지 간다' do
      # 여러 명을 멘션한 글이 JOIN 때문에 여러 번 나오지 않는지도 본다.
      10.times { |i| post!(1100 + i, mentioned: other).tap { |status| Fabricate(:mention, status: status, account: viewer.account) } }
      newest = post!(1200)

      seen = []
      url  = "/api/v1/accounts/#{author.id}/statuses?exclude_mentions=true&limit=1"

      8.times do
        get url, headers: headers
        seen.concat(response.parsed_body.pluck(:id).map(&:to_i))
        url = response.headers['Link'].to_s[/<([^>]+)>; rel="next"/, 1]
        break if url.nil?

        expect(url).to include('exclude_mentions=true')
      end

      expect(seen).to eq [newest.id, boost.id, self_thread.id, silent_mention.id, plain.id]
    end

    it 'min_id로 앞으로 넘길 때도 같다' do
      expect(fetch_ids({ exclude_mentions: true, limit: 1, min_id: plain.id })).to eq [silent_mention.id]
      expect(fetch_ids({ exclude_mentions: true, limit: 2, min_id: plain.id })).to eq [self_thread.id, silent_mention.id]
    end
  end

  it '글이 늘어도 글 목록을 거르는 쿼리 수는 1번이다' do
    20.times { |i| post!(1300 + i, mentioned: i.even? ? other : nil) }
    viewer.account.follow!(author)

    scope = AccountStatusesFilter.new(author, viewer.account, { exclude_mentions: true }).results.limit(20)
    expect { scope.to_a }.to execute_queries(1)

    # 첫 요청에만 있는 쿼리(토큰 사용 시각 등)를 빼고 비교한다.
    fetch_ids({ exclude_mentions: true, limit: 1 })
    few  = count_queries { fetch_ids({ exclude_mentions: true, limit: 2 }) }
    many = count_queries { fetch_ids({ exclude_mentions: true, limit: 10 }) }
    expect(many).to eq few
  end

  def count_queries(&block)
    count   = 0
    counter = ->(*, payload) { count += 1 unless %w(SCHEMA TRANSACTION).include?(payload[:name]) || payload[:cached] }
    ActiveSupport::Notifications.subscribed(counter, 'sql.active_record', &block)
    count
  end
end
