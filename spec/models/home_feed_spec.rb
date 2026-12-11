# frozen_string_literal: true

require 'rails_helper'

RSpec.describe HomeFeed do
  subject { described_class.new(account) }

  let(:account) { Fabricate(:account) }

  describe '#get' do
    before do
      Fabricate(:status, account: account, id: 1)
      Fabricate(:status, account: account, id: 2)
      Fabricate(:status, account: account, id: 3)
      Fabricate(:status, account: account, id: 10)
    end

    context 'when feed is generated' do
      before do
        redis.zadd(
          FeedManager.instance.key(:home, account.id),
          [[4, 4], [3, 3], [2, 2], [1, 1]]
        )
      end

      it 'gets statuses with ids in the range from redis' do
        results = subject.get(3)

        expect(results.map(&:id)).to eq [3, 2]
      end
    end

    context 'when feed is being generated' do
      before do
        redis.hset("account:#{account.id}:regeneration", { 'status' => 'running' })
      end

      it 'returns nothing' do
        results = subject.get(3)

        expect(results.map(&:id)).to eq []
      end
    end
  end

  describe '#get_without_mentions' do
    let(:other) { Fabricate(:account) }

    # Redis 점수는 실수라서, 같은 밀리초에 만든 ID처럼 너무 가까운 값은 구분되지 않는다.
    # 실제 피드와 같게 ID를 띄워서 직접 지정한다.
    def status_with_id(id, mentioned: false, **attributes)
      status = Fabricate(:status, account: account, id: id, **attributes)
      Fabricate(:mention, status: status, account: other) if mentioned
      status
    end

    def add_to_feed(*statuses)
      redis.zadd(FeedManager.instance.key(:home, account.id), statuses.map { |status| [status.id, status.id] })
    end

    it 'returns only statuses without mentions, newest first' do
      add_to_feed(status_with_id(1), status_with_id(2, mentioned: true), status_with_id(3))

      expect(subject.get_without_mentions(10).map(&:id)).to eq [3, 1]
    end

    it 'excludes replies to someone else even without mentions, but keeps self-replies' do
      parent_by_other = Fabricate(:status, account: other, id: 1)
      own_parent = status_with_id(2)
      add_to_feed(
        status_with_id(3, thread: parent_by_other),
        status_with_id(4, thread: own_parent),
        own_parent
      )

      expect(subject.get_without_mentions(10).map(&:id)).to eq [4, 2]
    end

    it 'judges a boost by the mentions of the boosted status' do
      mentioned = Fabricate(:status, account: other, id: 1)
      Fabricate(:mention, status: mentioned, account: account)
      plain = Fabricate(:status, account: other, id: 2)
      add_to_feed(status_with_id(3, reblog: mentioned), status_with_id(4, reblog: plain))

      expect(subject.get_without_mentions(10).map(&:id)).to eq [4]
    end

    it 'keeps reading the feed until the limit is filled' do
      plain = [status_with_id(1), status_with_id(2)]
      mentioned = (3..(HomeFeed::UNMENTIONED_BATCH_SIZE + 3)).map { |id| status_with_id(id, mentioned: true) }
      add_to_feed(*plain, *mentioned)

      expect(subject.get_without_mentions(2).map(&:id)).to eq [2, 1]
    end

    it 'returns the statuses right after min_id when paging forward' do
      add_to_feed(status_with_id(1), status_with_id(2), status_with_id(3, mentioned: true), status_with_id(4), status_with_id(5))

      expect(subject.get_without_mentions(2, nil, nil, 1).map(&:id)).to eq [4, 2]
    end
  end

  describe '#regenerating?' do
    context 'when an old-style string key is still in use' do
      it 'upgrades the key to a hash' do
        redis.set("account:#{account.id}:regeneration", true)

        expect(subject.regenerating?).to be true

        expect(redis.type("account:#{account.id}:regeneration")).to eq 'hash'
      end
    end

    context 'when feed is being generated' do
      before do
        redis.hset("account:#{account.id}:regeneration", { 'status' => 'running' })
      end

      it 'returns `true`' do
        expect(subject.regenerating?).to be true
      end
    end

    context 'when feed is not being generated' do
      context 'when the job is marked as finished' do
        before do
          redis.hset("account:#{account.id}:regeneration", { 'status' => 'finished' })
        end

        it 'returns `false`' do
          expect(subject.regenerating?).to be false
        end
      end

      context 'when the job key is missing' do
        it 'returns `false`' do
          expect(subject.regenerating?).to be false
        end
      end
    end
  end

  describe '#regeneration_in_progress!' do
    context 'when an old-style string key is still in use' do
      it 'upgrades the key to a hash' do
        redis.set("account:#{account.id}:regeneration", true)

        subject.regeneration_in_progress!

        expect(redis.type("account:#{account.id}:regeneration")).to eq 'hash'
      end
    end

    it 'sets the corresponding key in redis' do
      expect(redis.exists?("account:#{account.id}:regeneration")).to be false

      subject.regeneration_in_progress!

      expect(redis.exists?("account:#{account.id}:regeneration")).to be true
    end
  end

  describe '#regeneration_finished!' do
    context 'when an old-style string key is still in use' do
      it 'upgrades the key to a hash' do
        redis.set("account:#{account.id}:regeneration", true)

        subject.regeneration_finished!

        expect(redis.type("account:#{account.id}:regeneration")).to eq 'hash'
      end
    end

    it "sets the corresponding key's status to 'finished'" do
      redis.hset("account:#{account.id}:regeneration", { 'status' => 'running' })

      subject.regeneration_finished!

      expect(redis.hget("account:#{account.id}:regeneration", 'status')).to eq 'finished'
    end
  end
end
