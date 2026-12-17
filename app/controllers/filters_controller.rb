# frozen_string_literal: true

class FiltersController < ApplicationController
  layout 'admin'

  before_action :authenticate_user!
  before_action :set_filter, only: [:edit, :update, :destroy]

  def index
    @filters = current_account.custom_filters.includes(:keywords, :statuses).order(:phrase)
  end

  def new
    @filter = current_account.custom_filters.build(action: :warn)
    @filter.keywords.build
  end

  def edit; end

  def create
    return create_from_word if params.key?(:word)

    @filter = current_account.custom_filters.build(resource_params)

    if @filter.save
      redirect_to filters_path
    else
      render :new
    end
  end

  def update
    if @filter.update(resource_params)
      redirect_to filters_path
    else
      render :edit
    end
  end

  def destroy
    @filter.destroy
    redirect_to filters_path
  end

  private

  # "뮤트한 단어" 화면의 빠른 추가: 단어 하나가 들어간 글을 모든 곳에서 경고와 함께 접는다.
  def create_from_word
    word = params[:word].to_s.strip
    filter = current_account.custom_filters.build(
      title: word,
      context: CustomFilter::VALID_CONTEXTS,
      action: :warn,
      keywords_attributes: [{ keyword: word, whole_word: false }]
    )

    if filter.save
      redirect_to filters_path, notice: I18n.t('community_settings.filters.added', word: word)
    else
      redirect_to filters_path, alert: I18n.t('community_settings.filters.invalid', count: CustomFilter::TITLE_LENGTH_LIMIT)
    end
  end

  def set_filter
    @filter = current_account.custom_filters.find(params[:id])
  end

  def resource_params
    params.expect(custom_filter: [:title, :expires_in, :filter_action, context: [], keywords_attributes: [[:id, :keyword, :whole_word, :_destroy]]])
  end
end
