# frozen_string_literal: true

class ProcessHashtagsService < BaseService
  def call(status, _raw_tags = [])
    @status        = status
    @account       = status.account
    # 커뮤 서버: 해시태그 기능을 쓰지 않아서 글에 태그를 붙이지 않는다(#71). 글을 고치면 예전 태그도 떨어진다.
    @raw_tags      = []
    @previous_tags = status.tags.to_a
    @current_tags  = []

    assign_tags!
    update_featured_tags!
  end

  private

  def assign_tags!
    @status.tags = @current_tags = Tag.find_or_create_by_names(@raw_tags)
  end

  def update_featured_tags!
    return unless @status.distributable?

    added_tags = @current_tags - @previous_tags

    unless added_tags.empty?
      @account.featured_tags.where(tag_id: added_tags.map(&:id)).find_each do |featured_tag|
        featured_tag.increment(@status.created_at)
      end
    end

    removed_tags = @previous_tags - @current_tags

    unless removed_tags.empty?
      @account.featured_tags.where(tag_id: removed_tags.map(&:id)).find_each do |featured_tag|
        featured_tag.decrement(@status)
      end
    end
  end
end
