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
  it('requires duration for date mode (allows 0)', () => {
    expect(
      validateIntervalDraft({
        mode: 'date',
        accountingMinutes: null,
        accountingDate: '2026-01-01',
      }),
    ).toEqual(['duration_required']);
    expect(
      validateIntervalDraft({
        mode: 'date',
        accountingMinutes: 0,
        accountingDate: '2026-01-01',
      }),
    ).toEqual([]);
  });

  it('does not require duration for interval mode', () => {
    expect(
      validateIntervalDraft({
        mode: 'interval',
        accountingMinutes: null,
        start: 1000,
        finish: 2000,
      }),
    ).toEqual([]);
  });

  it('validates interval bounds', () => {
    expect(
      validateIntervalDraft({
        mode: 'interval',
        accountingMinutes: null,
        start: 2000,
        finish: 1000,
      }),
    ).toEqual(['finish_after_start']);
  });
});
