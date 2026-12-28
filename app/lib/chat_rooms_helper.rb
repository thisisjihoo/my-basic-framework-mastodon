# frozen_string_literal: true

# 커뮤 서버: 채팅에서 가릴 사람. 내가 차단한 사람과 나를 차단한 사람의 메시지는 보이지 않는다.
# 소유자는 남이 한 차단을 무시한다(StatusPolicy와 같은 기준).
module ChatRoomsHelper
  module_function

  def hidden_account_ids(account)
    ids  = account.blocking.ids
    ids += account.blocked_by.ids unless CommunityOperator.operator?(account)
    ids.uniq
  end
end
