# frozen_string_literal: true

# 커뮤 서버: 답장할 멘션.
# 나를 멘션한 글 중 아직 반응하지 않은 글(내가 마음을 누르지도, 답글을 달지도 않은 글)을 고른다.
# 내 글, 조용한(silent) 멘션, 지운 글, 차단·뮤트한 계정의 글, 정지·삭제 요청된 계정의 글은 뺀다.
class PendingMentionsQuery
  def initialize(account)
    @account = account
  end

  # @return [ActiveRecord::Relation<Status>] 최신순(Status 기본 정렬)
  def call
    Status
      .where(id: mentioned_status_ids)
      .where.not(visibility: :direct) # 채팅 메시지(DM)는 채팅 화면에서만 본다
      .without_hidden_group_posts(@account)
      .where.not(account_id: excluded_account_ids)
      .where(account_id: Account.without_suspended.select(:id))
      .where.not(id: favourited_status_ids)
      .where.not(id: replied_status_ids)
  end

  private

  def mentioned_status_ids
    Mention.where(account_id: @account.id, silent: false).select(:status_id)
  end

  def excluded_account_ids
    [@account.id, *@account.excluded_from_timeline_account_ids]
  end

  def favourited_status_ids
    Favourite.where(account_id: @account.id).select(:status_id)
  end

  def replied_status_ids
    # 지운 답글은 반응으로 보지 않는다(default_scope의 kept 적용).
    Status.where(account_id: @account.id).where.not(in_reply_to_id: nil).select(:in_reply_to_id)
  end
end
