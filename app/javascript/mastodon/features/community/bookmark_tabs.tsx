import { defineMessages, useIntl } from 'react-intl';

import { NavLink } from 'react-router-dom';

const messages = defineMessages({
  bookmarks: { id: 'navigation_bar.bookmarks', defaultMessage: 'Bookmarks' },
  favourites: {
    id: 'community.bookmark_tabs.favourites',
    defaultMessage: 'Likes',
  },
});

/**
 * 북마크 화면 위의 "북마크 | 마음" 탭(시안 Bookmarks·Likes).
 * 왼쪽 메뉴에는 북마크만 두고, 마음을 누른 글은 이 탭으로 본다.
 */
export const BookmarkTabs: React.FC = () => {
  const intl = useIntl();

  return (
    <div className='account__section-headline'>
      <NavLink exact to='/bookmarks'>
        <div>{intl.formatMessage(messages.bookmarks)}</div>
      </NavLink>

      <NavLink exact to='/favourites'>
        <div>{intl.formatMessage(messages.favourites)}</div>
      </NavLink>
    </div>
  );
};
