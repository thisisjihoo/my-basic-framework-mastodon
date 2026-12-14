# frozen_string_literal: true

# 이 서버는 다른 마스토돈 서버와 연합하지 않는다(연합 제한 모드).
# 다른 서버와 관련된 관리 화면과 관리 API는 주소로 들어와도 404를 돌려준다.
module CommunityFederationGuard
  extend ActiveSupport::Concern

  FEDERATION_CONTROLLER_PATHS = %w(
    admin/instances
    admin/domain_blocks
    admin/domain_allows
    admin/export_domain_blocks
    admin/export_domain_allows
    admin/relays
    admin/follow_recommendations
    api/v1/admin/domain_allows
    api/v1/admin/domain_blocks
  ).freeze

  FEDERATION_CONTROLLER_PREFIXES = %w(
    admin/instances/
    admin/trends/
    admin/fasp/
    api/v1/admin/trends/
  ).freeze

  included do
    before_action :hide_federation_pages
  end

  private

  def hide_federation_pages
    return unless limited_federation_mode?
    return unless federation_controller?

    skip_authorization if respond_to?(:skip_authorization, true)
    not_found
  end

  def federation_controller?
    FEDERATION_CONTROLLER_PATHS.include?(controller_path) || controller_path.start_with?(*FEDERATION_CONTROLLER_PREFIXES)
  end
end
