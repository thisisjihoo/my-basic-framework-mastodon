import { IntlProvider } from 'react-intl';

import { render, screen } from '@testing-library/react';

import { Router } from '@/mastodon/components/router';

import { BookmarkTabs } from '../bookmark_tabs';

describe('<BookmarkTabs />', () => {
  it('links bookmarks and likes', () => {
    render(
      <Router>
        <IntlProvider locale='en' messages={{}}>
          <BookmarkTabs />
        </IntlProvider>
      </Router>,
    );

    expect(
      screen.getByRole('link', { name: 'Bookmarks' }).getAttribute('href'),
    ).toBe('/bookmarks');
    expect(
      screen.getByRole('link', { name: 'Likes' }).getAttribute('href'),
    ).toBe('/favourites');
  });
});
