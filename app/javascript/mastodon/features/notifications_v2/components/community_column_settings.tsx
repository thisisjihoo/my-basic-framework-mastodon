import { useCallback } from 'react';

import { FormattedMessage } from 'react-intl';

import { fetchNotifications } from 'mastodon/actions/notification_groups';
import { changeSetting } from 'mastodon/actions/settings';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import SettingToggle from '../../notifications/components/setting_toggle';

/**
 * 커뮤 서버: 알림 화면의 톱니바퀴 설정.
 * 시안대로 '전체 목록에 보일 알림'(마음, 답글)과 '알림 설정 열기'만 둔다.
 */
export const CommunityColumnSettings: React.FC = () => {
  const settings = useAppSelector(
    (state) =>
      state.settings.get('notifications') as Immutable.Map<string, unknown>,
  );
  const dispatch = useAppDispatch();

  const handleChange = useCallback(
    (path: string[], checked: boolean) => {
      dispatch(changeSetting(['notifications', ...path], checked));
      // 보일 종류가 바뀌었으니 목록을 다시 불러온다.
      void dispatch(fetchNotifications());
    },
    [dispatch],
  );

  return (
    <div className='column-settings'>
      <section role='group' aria-labelledby='notifications-community-shows'>
        <h3 id='notifications-community-shows'>
          <FormattedMessage
            id='notifications.community.shows_in_all'
            defaultMessage='Shown in All'
          />
        </h3>

        <div className='column-settings__row'>
          <SettingToggle
            prefix='notifications'
            settings={settings}
            settingPath={['shows', 'favourite']}
            onChange={handleChange}
            label={
              <FormattedMessage
                id='notifications.community.favourites'
                defaultMessage='Favorites'
              />
            }
          />
          <SettingToggle
            prefix='notifications'
            settings={settings}
            settingPath={['shows', 'mention']}
            onChange={handleChange}
            label={
              <FormattedMessage
                id='notifications.community.replies'
                defaultMessage='Replies'
              />
            }
          />
        </div>
      </section>

      <section>
        <a
          className='button button-secondary'
          href='/settings/preferences/notifications'
        >
          <FormattedMessage
            id='notifications.community.open_settings'
            defaultMessage='Open notification settings'
          />
        </a>
      </section>
    </div>
  );
};
