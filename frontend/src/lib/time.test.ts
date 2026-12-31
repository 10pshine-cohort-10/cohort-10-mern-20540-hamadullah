import { formatDate, formatDateTime, formatRelativeTime } from './time';

const now = new Date('2026-06-15T12:00:00Z').getTime();
const ago = (milliseconds: number) => new Date(now - milliseconds).toISOString();
/** A time on the test machine's own clock, so the expected day is right in every time zone. */
const local = (year: number, monthIndex: number, day: number) =>
  new Date(year, monthIndex, day, 10, 0).toISOString();

describe('formatRelativeTime', () => {
  it.each([
    [10_000, 'just now'],
    [60_000, '1 minute ago'],
    [5 * 60_000, '5 minutes ago'],
    [2 * 3_600_000, '2 hours ago'],
    [26 * 3_600_000, 'yesterday'],
    [3 * 86_400_000, '3 days ago'],
  ])('%i ms ago is "%s"', (elapsed, expected) => {
    expect(formatRelativeTime(ago(elapsed), now)).toBe(expected);
  });

  it('shows a short date after a week, adding the year only when it differs', () => {
    expect(formatRelativeTime(local(2026, 2, 12), now)).toBe('12 Mar');
    expect(formatRelativeTime(local(2025, 2, 12), now)).toBe('12 Mar 2025');
  });

  it('treats a time slightly in the future (clock drift) as "just now"', () => {
    expect(formatRelativeTime(ago(-5_000), now)).toBe('just now');
  });
});

describe('formatDate and formatDateTime', () => {
  it('give a long, unambiguous date', () => {
    expect(formatDate(local(2026, 2, 12))).toBe('12 March 2026');
    expect(formatDateTime(local(2026, 2, 12))).toBe('12 March 2026 at 10:00');
  });
});
