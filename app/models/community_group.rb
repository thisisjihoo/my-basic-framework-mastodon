# frozen_string_literal: true

# == Schema Information
#
# Table name: community_groups
#
#  id         :bigint(8)        not null, primary key
#  deleted_at :datetime
#  name       :string           not null
#  created_at :datetime         not null
#  updated_at :datetime         not null
#

# 커뮤 서버: 그룹 멘션.
# - 글에 @그룹이름을 쓰면 그 글은 지금 그 그룹의 구성원만 본다(글쓴이와 열람 권한자는 예외).
#   볼 수 있는지는 StatusPolicy가 구성원 테이블로 판단한다.
# - 알림·피드·프로필·검색은 공식 코드대로 mentions를 쓰므로, 구성원마다 멘션 기록을 만들고
#   구성원이 바뀔 때 함께 맞춘다. 이 기록은 어떤 응답에도 내보내지 않는다.
class CommunityGroup < ApplicationRecord
  include Discard::Model

  self.discard_column = :deleted_at

  NAME_CHARACTERS = 'a-zA-Z0-9_가-힣'
  NAME_LENGTH = (2..20)

  # 멘션(Account::MENTION_RE)과 같은 자리에서 시작한다. @이름@서버 형태는 그룹이 아니다.
  TAG_RE = %r{(?<![=/[:word:]])@([#{NAME_CHARACTERS}]++)(?!@)}

  has_many :memberships, class_name: 'CommunityGroupMembership', inverse_of: :community_group, dependent: :delete_all
  has_many :accounts, through: :memberships
  has_many :statuses, inverse_of: :community_group, dependent: :restrict_with_exception

  normalizes :name, with: ->(name) { name.strip.unicode_normalize(:nfc) }

  validates :name, presence: true
  validates :name, length: { in: NAME_LENGTH }, format: { with: /\A[#{NAME_CHARACTERS}]+\z/o }, allow_blank: true
  validate :validate_unique_name, if: -> { name.present? && kept? }

  scope :named, ->(name) { where(arel_table[:name].lower.eq(name.to_s.downcase)) }
  scope :alphabetic, -> { order(:name) }

  class << self
    # 이 계정이 글에서 부른 그룹. 그룹을 부를 권한이 없으면 보통 글자로 본다.
    def tagged_by(account, *texts)
      return unless CommunityOperator.manage_groups?(account)

      groups = tagged_in(texts.compact.join("\n"))
      raise Mastodon::ValidationError, I18n.t('community_groups.errors.too_many') if groups.size > 1

      groups.first
    end

    def tagged_in(text)
      tokens = text.unicode_normalize(:nfc).scan(TAG_RE).flatten.map(&:downcase).uniq
      return [] if tokens.empty?

      groups = kept.to_a.sort_by { |group| -group.name.length }
      tokens.filter_map { |token| groups.find { |group| token_matches?(token, group.name.downcase) } }.uniq
    end

    # 본문에서 이 그룹을 부른 자리. 색을 넣는 데 쓰며, 조사는 빼고 이름까지만 가리킨다.
    def tag_entities(text, name)
      text.to_enum(:scan, TAG_RE).filter_map do
        match = Regexp.last_match
        next unless token_matches?(match[1].downcase, name.downcase)

        { group: match[1][0, name.length], indices: [match.begin(0), match.begin(0) + name.length + 1] }
      end
    end

    # 구성원으로 넣을 수 있는 계정: 지금 쓸 수 있는 이 서버 계정
    def eligible_accounts
      Account.local.without_suspended.without_requested_deletion.joins(:user).merge(User.confirmed.approved.enabled)
    end

    # 글을 내보낼 때 붙이는 그룹 정보. 받는 사람 수는 운영 계정에게만 준다.
    def status_payload(status, viewer)
      group = status.community_group

      { id: group.id.to_s, name: group.name, deleted: group.discarded? }.tap do |payload|
        payload[:recipients_count] = group.memberships.count if CommunityOperator.operator?(viewer)
      end
    end

    private

    # "@그룹A에게"처럼 이름 뒤에 조사가 붙어도 그룹으로 본다.
    # 못 알아보면 그룹 글이 다른 사람에게 보이므로, 한글이 이어지면 모두 그룹으로 친다.
    def token_matches?(token, name)
      token == name || (token.start_with?(name) && token[name.length].match?(/[가-힣]/))
    end
  end

  def member?(account)
    return false if account.nil? || discarded?

    memberships.exists?(account_id: account.id)
  end

  # 글에서 @로 부르면 알림을 받을 수 있는 사람: 구성원과, 어차피 모든 글을 보는 열람 권한자.
  # 볼 수 있는 사람이 늘어나지는 않는다.
  def reachable?(account)
    member?(account) || CommunityOperator.view_all?(account)
  end

  # 글을 올릴 때: 이 글을 볼 수 없는 사람의 멘션은 지우고, 모든 구성원에게 멘션 기록을 만든다.
  # notify_all이 아니면(그룹 글에 단 답글) 알림이 가지 않는 기록(silent)으로 만든다.
  def address!(status, notify_all:)
    with_lock do
      raise Mastodon::ValidationError, I18n.t('community_groups.errors.deleted') if discarded?

      member_ids = memberships.pluck(:account_id) - [status.account_id]
      status.mentions.where.not(account_id: member_ids).includes(account: { user: :role }).find_each { |mention| mention.destroy unless CommunityOperator.view_all?(mention.account) }
      Mention.insert_all(member_ids.map { |account_id| { status_id: status.id, account_id: account_id, silent: true } }, unique_by: [:account_id, :status_id]) if member_ids.any?

      if notify_all
        blocked_ids = status.account.block_relationships.where(target_account_id: member_ids).pluck(:target_account_id)
        status.mentions.where(account_id: member_ids - blocked_ids).update_all(silent: false)
      end
    end

    status.mentions.reset
    status.active_mentions.reset
  end

  # 새 구성원은 예전 그룹 글도 본다. 알림과 "답장할 멘션"에는 들어가지 않게 silent로 만든다.
  def add_member!(account)
    with_lock do
      raise ActiveRecord::RecordNotFound if discarded?
      next if memberships.exists?(account_id: account.id)

      memberships.create!(account: account)
      grant_previous_statuses!(account)
    end

    reindex_statuses!
  end

  def remove_member!(account)
    with_lock do
      memberships.where(account_id: account.id).delete_all
      CommunityGroupCleanup.new(self, account).revoke!
    end

    # 실시간으로도 지우므로 저장이 끝난 뒤에 한다.
    CommunityGroupCleanup.new(self, account).remove_from_home!
    reindex_statuses!
  end

  # 그룹을 지우면 이름은 다시 쓸 수 있고, 글은 운영 계정과 글쓴이만 본다.
  def dissolve!
    members = accounts.to_a

    discard!
    members.each { |account| remove_member!(account) }
  end

  private

  def grant_previous_statuses!(account)
    self.class.connection.exec_update(self.class.sanitize_sql([<<~SQL.squish, { group_id: id, account_id: account.id }]))
      INSERT INTO mentions (status_id, account_id, silent, created_at, updated_at)
      SELECT statuses.id, :account_id, TRUE, NOW(), NOW()
      FROM statuses
      WHERE statuses.community_group_id = :group_id AND statuses.account_id <> :account_id
      ON CONFLICT DO NOTHING
    SQL
  end

  def reindex_statuses!
    CommunityGroupReindexWorker.perform_async(id) if Chewy.enabled?
  end

  def validate_unique_name
    taken   = self.class.kept.named(name).where.not(id: id).exists?
    taken ||= Account.local.with_username(name).exists?

    errors.add(:name, :taken) if taken
  end
end
