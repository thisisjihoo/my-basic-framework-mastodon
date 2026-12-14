# frozen_string_literal: true

module Admin
  class BaseController < ApplicationController
    include Authorization
    include AccountableConcern
    include Admin::PermissionsConcern

    layout 'admin'

    # 연합을 끈 서버에서는 다른 서버와 관련된 관리 화면을 주소로도 열 수 없게 한다.
    FEDERATION_CONTROLLER_PATHS = %w(
      admin/instances
      admin/domain_blocks
      admin/domain_allows
      admin/export_domain_blocks
      admin/export_domain_allows
      admin/relays
      admin/follow_recommendations
    ).freeze

    FEDERATION_CONTROLLER_PREFIXES = %w(
      admin/instances/
      admin/trends/
      admin/fasp/
    ).freeze

    before_action :set_referrer_policy_header
    before_action :hide_federation_pages

    after_action :verify_authorized

    private

    def hide_federation_pages
      return unless limited_federation_mode?
      return unless FEDERATION_CONTROLLER_PATHS.include?(controller_path) || controller_path.start_with?(*FEDERATION_CONTROLLER_PREFIXES)

      skip_authorization
      not_found
    end

    def set_referrer_policy_header
      response.headers['Referrer-Policy'] = 'same-origin'
    end

    def set_user
      @user = Account.find(params[:account_id]).user || raise(ActiveRecord::RecordNotFound)
    end
  end
end
