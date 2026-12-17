import {
  fromScheduleParts,
  inOneHour,
  isTooSoon,
  tomorrowMorning,
  tonight,
  toScheduleParts,
} from '../schedule_time';

// 한국 시간 2026-12-18 00:30
const now = Date.parse('2026-12-17T15:30:00Z');

describe('schedule_time', () => {
  it('reads and writes Korean time regardless of the device time zone', () => {
    expect(toScheduleParts(now)).toEqual({ date: '2026-12-18', time: '00:30' });
    expect(
      fromScheduleParts({ date: '2026-12-18', time: '00:30' })?.getTime(),
    ).toBe(now);
  });

  it('returns null for empty or broken values', () => {
    expect(fromScheduleParts({ date: '', time: '09:00' })).toBeNull();
    expect(fromScheduleParts({ date: '2026-12-18', time: '' })).toBeNull();
    expect(fromScheduleParts({ date: 'x', time: '09:00' })).toBeNull();
  });

  it('offers quick choices by the Korean date', () => {
    expect(inOneHour(now)).toEqual({ date: '2026-12-18', time: '01:30' });
    expect(tonight(now)).toEqual({ date: '2026-12-18', time: '21:00' });
    expect(tomorrowMorning(now)).toEqual({ date: '2026-12-19', time: '09:00' });
  });

  it('needs more than 5 minutes', () => {
    expect(isTooSoon(new Date(now + 5 * 60 * 1000), now)).toBe(true);
    expect(isTooSoon(new Date(now + 5 * 60 * 1000 + 1), now)).toBe(false);
  });
});
