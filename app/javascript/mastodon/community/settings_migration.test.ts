import { fromJS } from 'immutable';

import { STORE_HYDRATE } from 'mastodon/actions/store';
import settingsReducer from 'mastodon/reducers/settings';

import {
  COMMUNITY_SETTINGS_VERSION,
  migrateCommunitySettings,
} from './settings_migration';

const hydrate = (saved: unknown) =>
  settingsReducer(undefined, {
    type: STORE_HYDRATE,
    state: fromJS({ settings: saved }),
  }) as ReturnType<typeof fromJS>;

const followRequestShown = (state: ReturnType<typeof fromJS>) =>
  state.getIn(['notifications', 'shows', 'follow_request']) as boolean;

describe('migrateCommunitySettings', () => {
  it('turns on follow requests for settings saved before the change', () => {
    // 예전에 저장된 설정: 버전 표시가 없고 follow_request가 꺼져 있다.
    const state = hydrate({
      notifications: { shows: { follow_request: false, favourite: false } },
    });

    expect(followRequestShown(state)).toBe(true);
    // 다른 종류의 저장값은 그대로 둔다.

    expect(state.getIn(['notifications', 'shows', 'favourite'])).toBe(false);

    expect(state.get('communitySettingsVersion')).toBe(
      COMMUNITY_SETTINGS_VERSION,
    );
  });

  it('respects a choice saved after the migration', () => {
    // 이용자가 톱니바퀴에서 다시 끈 경우: 버전과 함께 저장돼 있다.
    const state = hydrate({
      communitySettingsVersion: COMMUNITY_SETTINGS_VERSION,
      notifications: { shows: { follow_request: false } },
    });

    expect(followRequestShown(state)).toBe(false);
  });

  it('shows follow requests for brand-new users', () => {
    expect(followRequestShown(hydrate({}))).toBe(true);
  });

  it('does nothing when already up to date', () => {
    const settings = fromJS({
      communitySettingsVersion: COMMUNITY_SETTINGS_VERSION,
      notifications: { shows: { follow_request: false } },
    });

    expect(migrateCommunitySettings(settings)).toBe(settings);
  });
});
