# frozen_string_literal: true

# 커뮤 서버: 해시태그 기능을 쓰지 않는다(#71).
# 모든 글이 팔로워 전용이라 해시태그 모음은 늘 비어 있어서 기능을 뺐다.
# 목록을 읽는 API는 모바일 앱이 오류를 띄우지 않게 빈 목록을 주고, 나머지(태그 보기·팔로우·추천 등록 등)는 없는 것으로 본다.
module CommunityHashtagsDisabled
  extend ActiveSupport::Concern

  class_methods do
    # 상위 컨트롤러의 로그인·연합 끔 검사 뒤, 이 컨트롤러의 다른 before_action(태그 만들기 등)보다 먼저 돈다.
    # 그래서 클래스 맨 위에서 부른다.
    def disable_hashtags!(empty_list: [])
      before_action { hashtags_disabled!(empty_list.include?(action_name.to_sym)) }
    end
  end

  private

  def hashtags_disabled!(empty_list)
    if empty_list
      render json: []
    else
      not_found
    end
  end
end
