import {
  resolveTicketAccountingDate,
  sumIntervalDurations,
  sumIntervalMinutes,
  validateIntervalDraft,
} from './intervals.utils';

describe('sumIntervalMinutes', () => {
  it('sums minutes', () => {
    expect(sumIntervalMinutes([])).toBe(0);
    expect(sumIntervalMinutes([{ accountingMinutes: 10 }, { accountingMinutes: 20 }])).toBe(30);
  });
});

describe('sumIntervalDurations', () => {
  it('sums physical sf + date durations; skips open', () => {
    const start = 1_000_000;
    const finish = start + 30 * 60_000;
    expect(
      sumIntervalDurations([
        { start, finish, accountingMinutes: 99 },
        { start: null, finish: null, accountingMinutes: 15 },
        { start, finish: null, accountingMinutes: 0 },
      ]),
    ).toBe(30 + 15);
  });
});

describe('resolveTicketAccountingDate', () => {
  it('returns null for empty list', () => {
    expect(resolveTicketAccountingDate([])).toBeNull();
  });

  it('uses last closed interval by finish', () => {
    expect(
      resolveTicketAccountingDate([
        {
          start: 1,
          finish: 100,
          accountingMinutes: 1,
          accountingDate: '2026-01-01',
        },
        {
          start: 200,
          finish: 300,
          accountingMinutes: 2,
          accountingDate: '2026-01-03',
        },
      ]),
    ).toBe('2026-01-03');
  });

  it('falls back to open interval when none closed', () => {
    expect(
      resolveTicketAccountingDate([
        {
          start: 1,
          finish: null,
          accountingMinutes: 0,
          accountingDate: '2026-02-01',
        },
      ]),
    ).toBe('2026-02-01');
  });
});

describe('validateIntervalDraft', () => {
  it('requires positive minutes', () => {
    expect(
      validateIntervalDraft({
        mode: 'date',
        accountingMinutes: 0,
        accountingDate: '2026-01-01',
      }),
    ).toEqual(['accounting_minutes_required']);
  });

  it('accepts date mode', () => {
    expect(
      validateIntervalDraft({
        mode: 'date',
        accountingMinutes: 30,
        accountingDate: '2026-01-01',
      }),
    ).toEqual([]);
  });

  it('accepts interval mode', () => {
    expect(
      validateIntervalDraft({
        mode: 'interval',
        accountingMinutes: 30,
        start: 1000,
        finish: 2000,
      }),
    ).toEqual([]);
  });
});
