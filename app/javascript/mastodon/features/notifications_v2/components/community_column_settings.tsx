import { useCallback } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { fetchNotifications } from 'mastodon/actions/notification_groups';
import { changeSetting } from 'mastodon/actions/settings';
import { useIdentity } from 'mastodon/identity_context';
import {
  PERMISSION_MANAGE_REPORTS,
  PERMISSION_MANAGE_USERS,
} from 'mastodon/permissions';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import SettingToggle from '../../notifications/components/setting_toggle';

const messages = defineMessages({
  favourite: {
    id: 'notifications.community.favourites',
    defaultMessage: 'Favorites',
  },
  mention: { id: 'notifications.community.replies', defaultMessage: 'Replies' },
  follow: { id: 'notifications.community.follows', defaultMessage: 'Follows' },
  follow_request: {
    id: 'notifications.community.follow_requests',
    defaultMessage: 'Follow requests',
  },
  reblog: { id: 'notifications.community.boosts', defaultMessage: 'Boosts' },
  quote: { id: 'notifications.community.quotes', defaultMessage: 'Quotes' },
  poll: { id: 'notifications.community.polls', defaultMessage: 'Poll results' },
  status: {
    id: 'notifications.community.statuses',
    defaultMessage: 'New posts from people you subscribed to',
  },
  update: { id: 'notifications.community.updates', defaultMessage: 'Edits' },
  'admin.sign_up': {
    id: 'notifications.community.admin_sign_ups',
    defaultMessage: 'New sign-ups',
  },
  'admin.report': {
    id: 'notifications.community.admin_reports',
    defaultMessage: 'New reports',
  },
});

type ToggleKey = keyof typeof messages;

const USER_TOGGLES: ToggleKey[] = [
  'favourite',
  'mention',
  'follow',
  'follow_request',
  'reblog',
  'quote',
  'poll',
  'status',
  'update',
];

/**
 * 커뮤 서버: 알림 화면의 톱니바퀴 설정.
 * '전체 목록에 보일 알림'을 종류별로 켜고 끄고, '알림 설정 열기'로 이메일·푸시 설정에 간다.
 * 관계 끊김, 연간 결산, 컬렉션은 목록에 나오지 않으므로 토글도 없다.
 */
export const CommunityColumnSettings: React.FC = () => {
  const intl = useIntl();
  const { permissions } = useIdentity();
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

  const toggles: ToggleKey[] = [...USER_TOGGLES];
  if ((permissions & PERMISSION_MANAGE_USERS) === PERMISSION_MANAGE_USERS)
    toggles.push('admin.sign_up');
  if ((permissions & PERMISSION_MANAGE_REPORTS) === PERMISSION_MANAGE_REPORTS)
    toggles.push('admin.report');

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
          {toggles.map((key) => (
            <SettingToggle
              key={key}
              prefix='notifications'
              settings={settings}
              settingPath={['shows', key]}
              onChange={handleChange}
              label={intl.formatMessage(messages[key])}
            />
          ))}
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
