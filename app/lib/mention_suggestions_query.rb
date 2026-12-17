# frozen_string_literal: true

# 커뮤 서버: '@' 뒤에 친 글자로 이름이 시작하는 이 서버 사람을 찾는다.
# - 이름을 정하지 않은 사람은 화면에 아이디가 이름으로 보이므로 아이디로 찾는다.
# - 아무것도 안 쳤으면 모두. 팔로우한 사람이 먼저 온다.
# 검색 서버(Elasticsearch)와 상관없이 바로 나오도록 데이터베이스에서 찾는다.
class MentionSuggestionsQuery
  def initialize(account, query)
    @account = account
    @query   = query.to_s.strip.delete_prefix('@').unicode_normalize(:nfc)
  end

  def call
    scope = people
    scope = scope.where(shown_name.matches("#{Account.sanitize_sql_like(@query)}%")) if @query.present?
    scope.order(followed_first, accounts.lower(shown_name), :id)
  end

  private

  def accounts = Account.arel_table

  # 화면에 보이는 이름(Account#display_name이 비어 있으면 username)
  def shown_name
    name = Arel::Nodes::NamedFunction.new('NULLIF', [accounts[:display_name], Arel::Nodes.build_quoted('')])
    accounts.coalesce(name, accounts[:username])
  end

  def followed_first
    followed_ids = @account.active_relationships.select(:target_account_id)
    Arel::Nodes::Descending.new(Arel::Nodes::Grouping.new(accounts[:id].in(followed_ids.arel)))
  end

  def people
    CommunityGroup
      .eligible_accounts
      .where.not(id: @account.id)
      .where.not(id: @account.block_relationships.select(:target_account_id))
      .includes(:account_stat, user: :role)
  end
end
