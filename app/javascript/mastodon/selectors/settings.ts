import { createSelector } from '@reduxjs/toolkit';

import { excludedTypesForAll } from 'mastodon/community/notifications';
import type { RootState } from 'mastodon/store';

/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
// state.settings is not yet typed, so we disable some ESLint checks for those selectors
export const selectSettingsNotificationsShows = createSelector(
  [
    (state) =>
      state.settings.getIn(['notifications', 'shows']) as Immutable.Map<
        string,
        boolean
      >,
  ],
  (shows) => shows.toJS() as Record<string, boolean>,
);

// 커뮤 서버: 전체 탭은 SHOWN_NOTIFICATION_TYPES 중 톱니바퀴에서 켠 종류만 보인다(mastodon/community/notifications).
export const selectSettingsNotificationsExcludedTypes = createSelector(
  [selectSettingsNotificationsShows],
  (shows) => excludedTypesForAll(shows),
);

export const selectSettingsNotificationsQuickFilterShow = (state: RootState) =>
  state.settings.getIn(['notifications', 'quickFilter', 'show']) as boolean;

// 커뮤 서버: 필터는 '전체'와 '멘션'뿐이다. 예전에 저장한 다른 값(팔로우 등)은 '전체'로 본다.
export const selectSettingsNotificationsQuickFilterActive = (
  state: RootState,
) => {
  const active = state.settings.getIn([
    'notifications',
    'quickFilter',
    'active',
  ]) as string;

  return active === 'mention' ? 'mention' : 'all';
};

// 커뮤 서버: 종류별 아이콘 필터(고급 모드)는 쓰지 않고 항상 '전체 | 멘션'만 보여 준다.
export const selectSettingsNotificationsQuickFilterAdvanced = (
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- 공식 셀렉터와 같은 모양을 유지한다
  _state: RootState,
) => false;

export const selectSettingsNotificationsShowUnread = (state: RootState) =>
  state.settings.getIn(['notifications', 'showUnread']) as boolean;

export const selectNeedsNotificationPermission = (state: RootState) =>
  ((
    state.settings.getIn(['notifications', 'alerts']) as Immutable.Map<
      string,
      boolean
    >
  ).includes(true) &&
    state.notifications.get('browserSupport') &&
    state.notifications.get('browserPermission') === 'default' &&
    !state.settings.getIn([
      'notifications',
      'dismissPermissionBanner',
    ])) as boolean;

export const selectSettingsNotificationsMinimizeFilteredBanner = (
  state: RootState,
) =>
  state.settings.getIn(['notifications', 'minimizeFilteredBanner']) as boolean;

export const selectSettingsNotificationsGroupFollows = (state: RootState) =>
  state.settings.getIn(['notifications', 'group', 'follow']) as boolean;

/* eslint-enable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
