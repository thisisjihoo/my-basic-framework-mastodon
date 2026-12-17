# frozen_string_literal: true

# See also: USERNAME_RE in the Account class

class UniqueUsernameValidator < ActiveModel::Validator
  def validate(account)
    return if account.username.blank?

    scope = Account.with_username(account.username).with_domain(account.domain)
    scope = scope.where.not(id: account.id) if account.persisted?

    account.errors.add(:username, :taken) if scope.exists? || community_group_name?(account)
  end

  private

  # 커뮤 서버: 그룹 이름과 겹치는 아이디는 쓸 수 없다(@이름이 누구를 가리키는지 헷갈리지 않게).
  def community_group_name?(account)
    account.local? && CommunityGroup.kept.named(account.username).exists?
  end
end
