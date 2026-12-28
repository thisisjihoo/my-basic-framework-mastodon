# frozen_string_literal: true

require 'rails_helper'

RSpec.describe StatusLengthValidator do
  subject { Fabricate.build :status }

  before { stub_const 'StatusLengthValidator::MAX_CHARS', 100 }

  let(:over_limit_text) { 'a' * described_class::MAX_CHARS * 2 }

  context 'when status is remote' do
    before { subject.update! account: Fabricate(:account, domain: 'host.example') }

    it { is_expected.to allow_value(over_limit_text).for(:text) }
    it { is_expected.to allow_value(over_limit_text).for(:spoiler_text).against(:text) }
  end

  context 'when status is a local reblog' do
    before { subject.update! reblog: Fabricate(:status) }

    it { is_expected.to allow_value(over_limit_text).for(:text) }
    it { is_expected.to allow_value(over_limit_text).for(:spoiler_text).against(:text) }
  end

  context 'when text is over character limit' do
    it { is_expected.to_not allow_value(over_limit_text).for(:text).with_message(too_long_message) }
  end

  context 'when content warning text is over character limit' do
    it { is_expected.to_not allow_value(over_limit_text).for(:spoiler_text).against(:text).with_message(too_long_message) }
  end

  context 'when text and content warning combine to exceed limit' do
    before { subject.text = 'a' * 50 }

    it { is_expected.to_not allow_value('a' * 55).for(:spoiler_text).against(:text).with_message(too_long_message) }
  end

  context 'when status is a reply (커뮤 서버: 받는 사람 아이디는 세지 않음)' do
    let(:author) { Fabricate(:account, username: 'author') }
    let(:mentioned) { Fabricate(:account, username: 'mentioned') }
    let(:stranger) { Fabricate(:account, username: 'stranger') }
    let(:parent) { Fabricate(:status, account: author) }
    let(:body_limit) { 'a' * described_class::MAX_CHARS }

    before do
      Fabricate(:mention, status: parent, account: mentioned)
      subject.thread = parent
    end

    it 'does not count the leading reply mentions' do
      expect(subject).to allow_value("@author @mentioned #{body_limit}").for(:text)
    end

    it 'counts the body over the limit' do
      expect(subject).to_not allow_value("@author @mentioned #{body_limit}b").for(:text).with_message(too_long_message)
    end

    it 'counts mentions of people outside the thread' do
      stranger
      expect(subject).to_not allow_value("@stranger #{body_limit}").for(:text).with_message(too_long_message)
    end

    it 'counts a repeated mention only once as free' do
      expect(subject).to_not allow_value("@author @author #{body_limit}").for(:text).with_message(too_long_message)
    end

    it 'counts mentions that are not at the start' do
      expect(subject).to_not allow_value("b @author #{'a' * (described_class::MAX_CHARS - 9)}").for(:text).with_message(too_long_message)
    end

    it 'counts mentions removed from the parent (silent mentions)' do
      Fabricate(:mention, status: parent, account: stranger, silent: true)
      expect(subject).to_not allow_value("@stranger #{body_limit}").for(:text).with_message(too_long_message)
    end

    it 'only frees the author on a group post, so members cannot be found out' do
      group = Fabricate(:community_group)
      parent.update!(community_group: group, visibility: :limited)
      expect(subject).to_not allow_value("@mentioned #{body_limit}").for(:text).with_message(too_long_message)
      expect(subject).to allow_value("@author #{body_limit}").for(:text)
    end

    it 'counts the reply mentions when the status is not a reply' do
      subject.thread = nil
      expect(subject).to_not allow_value("@author #{body_limit}").for(:text).with_message(too_long_message)
    end
  end

  context 'when text has space separated linkable URLs' do
    let(:text) { [starting_string, example_link].join(' ') }

    it { is_expected.to allow_value(text).for(:text) }
  end

  context 'when text has non-separated URLs' do
    let(:text) { [starting_string, example_link].join }

    it { is_expected.to_not allow_value(text).for(:text).with_message(too_long_message) }
  end

  context 'with excessively long URLs' do
    let(:text) { "http://example.com/valid?#{'#foo?' * 1000}" }

    it { is_expected.to_not allow_value(text).for(:text).with_message(too_long_message) }
  end

  context 'when remote account usernames cause limit excess' do
    let(:text) { ('a' * 75) + " @alice@#{'b' * 30}.com" }

    it { is_expected.to allow_value(text).for(:text) }
  end

  context 'when remote usernames are attached to long domains' do
    let(:text) { "@alice@#{'b' * Extractor::MAX_DOMAIN_LENGTH * 2}.com" }

    it { is_expected.to_not allow_value(text).for(:text).with_message(too_long_message) }
  end

  context 'with special character strings' do
    let(:multibyte_emoji) { '✨' * described_class::MAX_CHARS }
    let(:zwj_sequence) { '🏳️‍⚧️' * described_class::MAX_CHARS }

    it { is_expected.to allow_values(multibyte_emoji, zwj_sequence).for(:text) }
  end

  private

  def too_long_message
    I18n.t('statuses.over_character_limit', max: described_class::MAX_CHARS)
  end

  def starting_string
    'a' * 76
  end

  def example_link
    "http://#{'b' * 30}.com/example"
  end
end
