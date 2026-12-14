// 커뮤 서버: 저장된 웹 설정을 우리 서버의 기본값으로 한 번만 맞춘다.
// 웹은 설정 전체를 서버에 저장하므로, 기본값(reducers/settings.js)을 바꿔도 이미 저장된
// 값이 이긴다. 그래서 버전 표시(communitySettingsVersion)를 두고, 그보다 낮을 때만 고친다.
// 고친 뒤 이용자가 톱니바퀴에서 다시 끈 값은 버전이 함께 저장되므로 그대로 존중된다.
import type { Map as ImmutableMap } from 'immutable';

export const COMMUNITY_SETTINGS_VERSION = 1;

type Settings = ImmutableMap<string, unknown>;

export const migrateCommunitySettings = (settings: Settings): Settings => {
  const version =
    (settings.get('communitySettingsVersion') as number | undefined) ?? 0;

  if (version >= COMMUNITY_SETTINGS_VERSION) {
    return settings;
  }

  let migrated = settings;

  if (version < 1) {
    // 1: 팔로우 요청 알림을 전체 탭에 보이게 한다(2026-12-11 결정).
    migrated = migrated.setIn(
      ['notifications', 'shows', 'follow_request'],
      true,
    );
  }

  return migrated.set('communitySettingsVersion', COMMUNITY_SETTINGS_VERSION);
};
