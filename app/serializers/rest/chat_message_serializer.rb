# frozen_string_literal: true

# 커뮤 서버: 채팅 메시지. 앞에 붙은 받는 사람 @아이디는 빼고 글자만 보낸다.
# unread_count는 아직 안 읽은 참여자 수다. 보는 사람이 읽음 표시를 껐으면 보내지 않는다(nil).
class REST::ChatMessageSerializer < ActiveModel::Serializer
  attributes :id, :text, :created_at, :unread_count

  belongs_to :account, serializer: REST::AccountSerializer

  def id
    object.id.to_s
  end

  def text
    instance_options[:room].display_text(object, instance_options[:accts])
  end

  def unread_count
    instance_options[:unread_counts]&.fetch(object.id, nil)
  end
end
