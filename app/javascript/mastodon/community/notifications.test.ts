import {
  excludedTypesForAll,
  excludedTypesForQuickFilter,
  showsNotificationInColumn,
} from './notifications';

const shownTypes = [
  'favourite',
  'mention',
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
  'moderation_warning',
];

const hiddenTypes = [
  'severed_relationships',
  'annual_report',
  'added_to_collection',
  'collection_update',
];

describe('excludedTypesForAll', () => {
  test('excludes only severed relationships, annual reports and collections by default', () => {
    expect(excludedTypesForAll({}).sort()).toEqual([...hiddenTypes].sort());
  });

  test('keeps hidden types excluded even if enabled in settings', () => {
    expect(
      excludedTypesForAll({ annual_report: true, collections: true }),
    ).toEqual(expect.arrayContaining(hiddenTypes));
  });

  test('lets the user hide a shown type', () => {
    expect(excludedTypesForAll({ favourite: false })).toContain('favourite');
    expect(excludedTypesForAll({ follow: false })).toContain('follow');
  });

  test('hides quote edit notifications together with post edits', () => {
    const excluded = excludedTypesForAll({ update: false });

    expect(excluded).toContain('update');
    expect(excluded).toContain('quoted_update');
  });
});

describe('excludedTypesForQuickFilter', () => {
  test('keeps only mentions for the mention tab, without quotes', () => {
    const excluded = excludedTypesForQuickFilter('mention');

    expect(excluded).not.toContain('mention');
    expect(excluded).toEqual(
      expect.arrayContaining(['quote', 'favourite', 'follow']),
    );
  });
});

describe('showsNotificationInColumn', () => {
  test.each(shownTypes)('shows %s in the all tab', (type) => {
    expect(showsNotificationInColumn(type, 'all', {})).toBe(true);
  });

  test.each(hiddenTypes)('hides %s even if enabled in settings', (type) => {
    expect(showsNotificationInColumn(type, 'all', { [type]: true })).toBe(
      false,
    );
  });

  test('respects types hidden in settings', () => {
    expect(
      showsNotificationInColumn('favourite', 'all', { favourite: false }),
    ).toBe(false);
    expect(
      showsNotificationInColumn('quoted_update', 'all', { update: false }),
    ).toBe(false);
  });

  test('shows only mentions in the mention tab', () => {
    expect(showsNotificationInColumn('mention', 'mention', {})).toBe(true);
    expect(showsNotificationInColumn('quote', 'mention', {})).toBe(false);
    expect(showsNotificationInColumn('favourite', 'mention', {})).toBe(false);
  });
});
