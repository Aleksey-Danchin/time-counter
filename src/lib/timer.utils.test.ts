import { formatElapsed, formatTimerStartClock } from './timer.utils';

describe('formatElapsed', () => {
  it('formats under one hour as MM:SS', () => {
    const start = 1_000_000;
    expect(formatElapsed(start, start)).toBe('00:00');
    expect(formatElapsed(start, start + 5_000)).toBe('00:05');
    expect(formatElapsed(start, start + 65_000)).toBe('01:05');
    expect(formatElapsed(start, start + 59 * 60_000 + 59_000)).toBe('59:59');
  });

  it('formats one hour and above as H:MM:SS', () => {
    const start = 1_000_000;
    expect(formatElapsed(start, start + 3_600_000)).toBe('1:00:00');
    expect(formatElapsed(start, start + 3_661_000)).toBe('1:01:01');
    expect(formatElapsed(start, start + 12 * 3_600_000 + 5 * 60_000 + 7_000)).toBe('12:05:07');
  });

  it('clamps negative elapsed to 00:00', () => {
    expect(formatElapsed(2_000_000, 1_000_000)).toBe('00:00');
  });
});

describe('formatTimerStartClock', () => {
  it('formats local HH:MM', () => {
    const date = new Date(2026, 10, 28, 9, 5, 30);
    expect(formatTimerStartClock(date.getTime())).toBe('09:05');
  });
});
