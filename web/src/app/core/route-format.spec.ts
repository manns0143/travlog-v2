import { formatDistance, formatDuration } from './route-format';

describe('route formatting', () => {
  it('formats durations like iOS', () => {
    expect(formatDuration(20)).toBe('<1 min');
    expect(formatDuration(1700)).toBe('28 min');
    expect(formatDuration(3900)).toBe('1 h 5 min');
    expect(formatDuration(7200)).toBe('2 h');
  });

  it('formats distances like v1', () => {
    expect(formatDistance(847)).toBe('850 m');
    expect(formatDistance(2100)).toBe('2.1 km');
    expect(formatDistance(12_400)).toBe('12 km');
  });
});
