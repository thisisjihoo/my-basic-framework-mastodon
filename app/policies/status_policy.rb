# frozen_string_literal: true

class StatusPolicy < ApplicationPolicy
  def show?
    return false if author.unavailable?
    # 커뮤 서버: 모든 글 열람 권한자(소유자 포함)는 팔로우 없이 모든 공개 범위의 글을 본다.
    # 마음·답글 등 반응도 할 수 있다(2026-12-14 결정). 글쓴이의 차단은 소유자만 무시하고,
    # 권한을 받은 사람이 차단당했으면 공식 규칙으로 판단한다.
    # 커뮤 서버: 부스트는 원래 글을 볼 수 있는 사람에게만 보인다(팔로워 전용 글도 부스트할 수 있으므로).
    # 열람 권한 판단보다 먼저 한다. 원래 글은 이 정책으로 다시 판단하므로 열람 권한과
    # "권한을 받은 사람은 원래 글쓴이에게 차단당하면 못 본다" 규칙이 그대로 적용된다.
    return false if record.hidden_private_reblog?(current_account)
    return true if CommunityOperator.view_all?(current_account) && (CommunityOperator.operator?(current_account) || !author_blocking?)

    if record.community_group_id?
      # 커뮤 서버: 그룹 글은 멘션 기록이 아니라 지금의 구성원인지로 판단한다.
      owned? || (!author_blocking? && record.community_group.member?(current_account))
    elsif chat_room
      # 커뮤 서버: 채팅 메시지는 지금 방에 남아 있는 참여자만 본다. 나간 사람은 자기가 보낸 메시지도 못 본다.
      !author_blocking? && chat_room.active_member?(current_account)
    elsif requires_mention?
      owned? || mention_exists?
    elsif private?
      owned? || following_author? || mention_exists?
    else
      current_account.nil? || (!author_blocking? && !author_blocking_domain?)
    end
  end

  def quote?
    show? && !blocking_author? && record.quote_policy_for_account(current_account) != :denied
  end

  # 커뮤 서버: 모든 글이 팔로워 전용이라 팔로워 전용 글도 볼 수 있는 사람은 부스트할 수 있다(2026-12-18 결정).
  # 채팅(DM)과 그룹 글은 공식처럼 부스트할 수 없다.
  def reblog?
    !requires_mention? && show? && !blocking_author?
  end

  def favourite?
    show? && !blocking_author?
  end

  def destroy?
    owned?
  end

  alias unreblog? destroy?

  def update?
    owned?
  end

  private

  def chat_room
    return @chat_room if defined?(@chat_room)

    @chat_room = ChatRoom.for_status(record)
  end

  def requires_mention?
    record.direct_visibility? || record.limited_visibility?
  end

  def owned?
    author.id == current_account&.id
  end

  def private?
    record.private_visibility?
  end

  def mention_exists?
    return false if current_account.nil?

    if record.mentions.loaded?
      record.mentions.any? { |mention| mention.account_id == current_account.id }
    else
      record.mentions.exists?(account: current_account)
    end
  end

  def author_blocking_domain?
    return false if current_account.nil? || current_account.domain.nil?

    author.domain_blocking?(current_account.domain)
  end

  def blocking_author?
    return false if current_account.nil?

    current_account.blocking?(author)
  end

  def author_blocking?
    return false if current_account.nil?

    current_account.blocked_by?(author)
  end

  def following_author?
    return false if current_account.nil?

    current_account.following?(author)
  end

  def author
    record.account
  end
end
