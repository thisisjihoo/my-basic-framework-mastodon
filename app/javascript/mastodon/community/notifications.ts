// 커뮤 서버: 알림 목록에 보일 종류를 정한다.
// 전체 탭 = 아래 SHOWN_TYPES(톱니바퀴에서 종류별로 끌 수 있음), 멘션 탭 = 답글(mention)만.
// HIDDEN_TYPES(관계 끊김, 연간 결산, 컬렉션)는 목록에 넣지 않는다.

import { allNotificationTypes } from 'mastodon/api_types/notifications';

export const SHOWN_NOTIFICATION_TYPES = [
  'favourite',
  'mention',
  'follow',
  'follow_request',
  'reblog',
  'quote',
  'poll',
  'status',
  'update',
  'admin.sign_up',
  'admin.report',
  'moderation_warning',
] as const;

export const HIDDEN_NOTIFICATION_TYPES = [
  'severed_relationships',
  'annual_report',
  'added_to_collection',
  'collection_update',
] as const;

// 설정(shows)의 키와 실제 알림 종류가 다른 경우. 인용한 글의 수정 알림은 '글 수정'에 속한다.
const SETTING_KEY_FOR_TYPE: Partial<Record<string, string>> = {
  quoted_update: 'update',
};

const settingKeyFor = (type: string) => SETTING_KEY_FOR_TYPE[type] ?? type;

export function isShownNotificationType(type: string): boolean {
  return (SHOWN_NOTIFICATION_TYPES as readonly string[]).includes(
    settingKeyFor(type),
  );
}

const everyType = (): string[] => [...allNotificationTypes, 'quoted_update'];

/**
 * 전체 탭에서 서버에 보낼 exclude_types.
 * 숨기는 종류는 항상 빼고, 보이는 종류는 톱니바퀴 설정(shows)으로 끌 수 있다.
 */
export function excludedTypesForAll(
  shows: Partial<Record<string, boolean>>,
): string[] {
  return everyType().filter(
    (type) =>
      !isShownNotificationType(type) || shows[settingKeyFor(type)] === false,
  );
}

/**
 * 빠른 필터(멘션 탭)에서 서버에 보낼 exclude_types. 고른 종류 하나만 남긴다.
 * 공식 '멘션' 필터는 인용(quote)도 포함하지만, 여기서는 답글(mention)만 남긴다.
 */
export function excludedTypesForQuickFilter(filter: string): string[] {
  return everyType().filter(
    (type) => type !== filter || !isShownNotificationType(type),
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
  if (!isShownNotificationType(type)) return false;
  if (activeFilter === 'all') return shows[settingKeyFor(type)] !== false;

  return activeFilter === type;
}
