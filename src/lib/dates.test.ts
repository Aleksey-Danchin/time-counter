import { accountingDateFromStart, nowUtcMs, toAccountingDate } from './dates';

// Все ожидаемые значения заданы через локальный конструктор Date,
// поэтому тесты не зависят от часового пояса машины, на которой запущены.
describe('toAccountingDate', () => {
  it('formats the local calendar date as YYYY-MM-DD', () => {
    expect(toAccountingDate(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05');
  });

  it('uses the local date even near midnight', () => {
    expect(toAccountingDate(new Date(2026, 2, 1, 0, 30))).toBe('2026-03-01');
    expect(toAccountingDate(new Date(2026, 2, 1, 23, 59))).toBe('2026-03-01');
  });

  it('pads single-digit month and day', () => {
    expect(toAccountingDate(new Date(2026, 8, 9, 10, 0))).toBe('2026-09-09');
  });
});

describe('accountingDateFromStart', () => {
  it('derives the accounting date from the UTC start timestamp', () => {
    const start = new Date(2026, 4, 17, 9, 15).getTime();
    expect(accountingDateFromStart(start)).toBe('2026-05-17');
  });
});

describe('nowUtcMs', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the current time in milliseconds since epoch', () => {
    jest.setSystemTime(new Date('2026-11-28T08:00:00.000Z'));
    expect(nowUtcMs()).toBe(Date.UTC(2026, 10, 28, 8, 0, 0));
  });
});
