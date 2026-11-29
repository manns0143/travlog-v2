import { describeDates, formatDateRange, todayIso, tripTiming } from './dates';

// Browsers put thin spaces around "–" in ranges; compare with ordinary spaces
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('dates', () => {
  it('formats ranges within a month, across months and across years', () => {
    expect(plain(formatDateRange('2026-11-07', '2026-11-13'))).toBe('7 – 13 Nov 2026');
    expect(plain(formatDateRange('2026-11-28', '2026-12-03'))).toBe('28 Nov – 3 Dec 2026');
    expect(plain(formatDateRange('2026-12-28', '2027-01-03'))).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(plain(formatDateRange('2026-11-07', '2026-11-07'))).toBe('7 Nov 2026');
  });

  it('gives today as YYYY-MM-DD in local time', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });

  it('classifies trips at the exact boundaries', () => {
    const today = '2026-11-10';
    const t = (startDate: string | null, endDate: string | null) =>
      tripTiming({ startDate, endDate }, today);

    expect(t('2026-11-07', '2026-11-13')).toBe('now');
    expect(t('2026-11-10', '2026-11-12')).toBe('now'); // starts today
    expect(t('2026-11-01', '2026-11-10')).toBe('now'); // ends today
    expect(t('2026-11-11', '2026-11-12')).toBe('upcoming');
    expect(t('2026-11-01', '2026-11-09')).toBe('past');
    expect(t(null, null)).toBe('undated');
  });

  it('describes a trip’s dates and length', () => {
    expect(plain(describeDates({ startDate: '2026-11-07', endDate: '2026-11-13' }))).toBe(
      '7 – 13 Nov 2026 · 7 days',
    );
    expect(plain(describeDates({ startDate: '2026-11-07', endDate: '2026-11-07' }))).toBe(
      '7 Nov 2026 · 1 day',
    );
    expect(describeDates({ startDate: null, endDate: null })).toBe('No dates');
  });
});
