import {
  excludedTypesForAll,
  excludedTypesForQuickFilter,
  showsNotificationInColumn,
} from './notifications';

describe('excludedTypesForAll', () => {
  test('excludes every type except favourites and mentions', () => {
    const excluded = excludedTypesForAll({});

    expect(excluded).not.toContain('favourite');
    expect(excluded).not.toContain('mention');
    expect(excluded).toEqual(
      expect.arrayContaining([
        'follow',
        'follow_request',
        'reblog',
        'quote',
        'poll',
        'status',
        'update',
        'quoted_update',
        'admin.sign_up',
        'admin.report',
        'added_to_collection',
        'collection_update',
      ]),
    );
  });

  test('ignores shows settings that try to enable other types', () => {
    expect(excludedTypesForAll({ follow: true, reblog: true })).toEqual(
      expect.arrayContaining(['follow', 'reblog']),
    );
  });

  test('lets the user hide favourites or mentions', () => {
    expect(excludedTypesForAll({ favourite: false })).toContain('favourite');
    expect(excludedTypesForAll({ mention: false })).toContain('mention');
  });
});

describe('excludedTypesForQuickFilter', () => {
  test('keeps only mentions for the mention tab, without quotes', () => {
    const excluded = excludedTypesForQuickFilter('mention');

    expect(excluded).not.toContain('mention');
    expect(excluded).toContain('quote');
    expect(excluded).toContain('favourite');
  });

  test('keeps nothing for a filter outside favourites and mentions', () => {
    expect(excludedTypesForQuickFilter('follow')).toContain('follow');
  });
});

describe('showsNotificationInColumn', () => {
  test('shows favourites and mentions in the all tab', () => {
    expect(showsNotificationInColumn('favourite', 'all', {})).toBe(true);
    expect(showsNotificationInColumn('mention', 'all', {})).toBe(true);
  });

  test('hides other types even if enabled in settings', () => {
    expect(showsNotificationInColumn('follow', 'all', { follow: true })).toBe(
      false,
    );
    expect(showsNotificationInColumn('quote', 'mention', {})).toBe(false);
  });

  test('respects hidden favourites and mentions in the all tab', () => {
    expect(
      showsNotificationInColumn('favourite', 'all', { favourite: false }),
    ).toBe(false);
  });

  test('shows only mentions in the mention tab', () => {
    expect(showsNotificationInColumn('mention', 'mention', {})).toBe(true);
    expect(showsNotificationInColumn('favourite', 'mention', {})).toBe(false);
  });
});
