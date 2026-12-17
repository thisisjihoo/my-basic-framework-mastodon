# frozen_string_literal: true

# 운영 화면(서버원 관리, 역할)에서 쓰는 이 서버 전용 도우미.
module CommunityRolesHelper
  # 시안(docs/design/RoleEdit.dc.html)의 순서. "more"는 접어 둔다.
  # 여기에 없는 권한은 이 서버에서 쓰지 않거나(연합, 웹훅 등) 소유자만 갖는 것(관리자, 초대)이라 화면에 안 보인다.
  ROLE_PERMISSION_GROUPS = {
    community: UserRole::Flags::CATEGORIES[:community],
    official: %i(view_dashboard manage_reports manage_users manage_announcements manage_custom_emojis view_audit_log).freeze,
    more: %i(manage_user_access delete_user_data manage_appeals manage_blocks manage_settings manage_rules manage_roles).freeze,
  }.freeze

  def community_role_permission_groups
    ROLE_PERMISSION_GROUPS
  end

  def community_visible_permissions
    ROLE_PERMISSION_GROUPS.values.flatten.map(&:to_s)
  end

  def community_role_name(role)
    if role.nil? || role.everyone? || role.nobody?
      t('admin.roles.everyone')
    elsif role.administrator? && role.name == 'Owner'
      t('community_settings.roles.owner')
    else
      role.name
    end
  end

  def community_role_people_count(role)
    role.everyone? ? User.where(role_id: [nil, role.id]).count : role.users.count
  end

  def community_role_filter_options
    [[community_role_name(nil), AccountFilter::NO_ROLE]] + UserRole.assignable.map { |role| [community_role_name(role), role.id] }
  end

  # 내가 이 사람에게 줄 수 있는 역할만. 소유자는 한 명이라 목록에서 뺀다(서버 검사는 User#validate_role_elevation).
  def community_role_options(user)
    grantable = UserRole.assignable.reject { |role| role.administrator? || role.overrides?(current_user.role) || community_permission_missing?(role) }

    [[community_role_name(nil), '']] + (grantable | [user.role].reject(&:everyone?)).map { |role| [community_role_name(role), role.id] }
  end

  def community_member_status(account)
    if account.suspended?
      t('admin.accounts.moderation.suspended')
    elsif account.user_disabled?
      t('admin.accounts.disabled')
    elsif account.silenced?
      t('admin.accounts.moderation.silenced')
    elsif account.user_pending?
      t('admin.accounts.pending')
    end
  end

  private

  def community_permission_missing?(role)
    UserRole::Flags::CATEGORIES[:community].any? { |privilege| role.permissions_as_keys.include?(privilege.to_s) && !current_user.can?(privilege) }
  end
end
