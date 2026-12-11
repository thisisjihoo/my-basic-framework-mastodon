// 커뮤 서버: 알림 목록에 보일 종류를 정한다.
// 전체 탭 = 마음(favourite) + 답글(mention), 멘션 탭 = 답글(mention)만.
// 그 밖의 종류(팔로우, 부스트, 인용, 투표, 관리자 알림 등)는 목록에 넣지 않는다.

import { allNotificationTypes } from 'mastodon/api_types/notifications';

export const COMMUNITY_NOTIFICATION_TYPES = ['favourite', 'mention'] as const;

type CommunityNotificationType = (typeof COMMUNITY_NOTIFICATION_TYPES)[number];

// allNotificationTypes에 없지만 서버가 보내는 종류도 함께 막는다.
const EXTRA_NOTIFICATION_TYPES = ['quoted_update'] as const;

export function isCommunityNotificationType(
  type: string,
): type is CommunityNotificationType {
  return (COMMUNITY_NOTIFICATION_TYPES as readonly string[]).includes(type);
}

const otherTypes = (): string[] =>
  [...allNotificationTypes, ...EXTRA_NOTIFICATION_TYPES].filter(
    (type) => !isCommunityNotificationType(type),
  );

/**
 * 전체 탭에서 서버에 보낼 exclude_types.
 * 마음·답글 외의 종류는 항상 빼고, 마음·답글은 톱니바퀴 설정(shows)으로 끌 수 있다.
 */
export function excludedTypesForAll(
  shows: Partial<Record<string, boolean>>,
): string[] {
  const hidden = COMMUNITY_NOTIFICATION_TYPES.filter(
    (type) => shows[type] === false,
  );

  return [...otherTypes(), ...hidden];
}

/**
 * 빠른 필터(멘션 탭 등)에서 서버에 보낼 exclude_types. 고른 종류 하나만 남긴다.
 * 공식 '멘션' 필터는 인용(quote)도 포함하지만, 여기서는 답글(mention)만 남긴다.
 */
export function excludedTypesForQuickFilter(filter: string): string[] {
  return [...allNotificationTypes, ...EXTRA_NOTIFICATION_TYPES].filter(
    (type) => type !== filter || !isCommunityNotificationType(type),
  );
}

/**
 * 실시간으로 받은 알림을 지금 보고 있는 탭에 넣을지 정한다.
 */
export function showsNotificationInColumn(
  type: string,
  activeFilter: string,
  shows: Partial<Record<string, boolean>>,
): boolean {
  if (!isCommunityNotificationType(type)) return false;
  if (activeFilter === 'all') return shows[type] !== false;

  return activeFilter === type;
}
