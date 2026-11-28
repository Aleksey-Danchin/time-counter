import {
  groupTicketsByDay,
  isAccountedAbovePhysical,
  physicalMinutes,
  resolveAccountingDate,
  validateTicketDraft,
  type TicketDraft,
} from './tickets.utils';

function draft(overrides: Partial<TicketDraft> = {}): TicketDraft {
  return {
    mode: 'date',
    accountingMinutes: 30,
    accountingDate: '2026-11-28',
    tagIds: ['tag1'],
    ...overrides,
  };
}

describe('physicalMinutes', () => {
  it('returns floored minutes between start and finish', () => {
    const start = Date.UTC(2026, 10, 28, 10, 0, 0);
    const finish = Date.UTC(2026, 10, 28, 11, 30, 40);
    expect(physicalMinutes(start, finish)).toBe(90);
  });

  it('returns null when either bound is missing', () => {
    expect(physicalMinutes(null, 100)).toBeNull();
    expect(physicalMinutes(100, null)).toBeNull();
    expect(physicalMinutes(undefined, undefined)).toBeNull();
  });

  it('returns null when finish is not after start', () => {
    expect(physicalMinutes(100, 100)).toBeNull();
    expect(physicalMinutes(200, 100)).toBeNull();
  });
});

describe('isAccountedAbovePhysical', () => {
  it('is true only when accounted exceeds physical', () => {
    expect(isAccountedAbovePhysical(100, 90)).toBe(true);
    expect(isAccountedAbovePhysical(90, 90)).toBe(false);
    expect(isAccountedAbovePhysical(80, 90)).toBe(false);
  });

  it('is false when physical is unknown (date mode)', () => {
    expect(isAccountedAbovePhysical(120, null)).toBe(false);
  });
});

describe('validateTicketDraft', () => {
  it('accepts a valid date-mode draft', () => {
    expect(validateTicketDraft(draft())).toEqual([]);
  });

  it('rejects negative accounting minutes and allows zero', () => {
    expect(
      validateTicketDraft(
        draft({
          accountingMinutes: -1,
          tagIds: [],
        }),
      ),
    ).toEqual(['accounting_minutes_required']);
    expect(validateTicketDraft(draft({ accountingMinutes: 0, tagIds: [] }))).toEqual([]);
  });

  it('allows empty tags (no tag is applied on save)', () => {
    expect(validateTicketDraft(draft({ tagIds: [] }))).toEqual([]);
  });

  it('requires finish after start in interval mode', () => {
    const start = Date.UTC(2026, 10, 28, 10, 0, 0);
    expect(
      validateTicketDraft(
        draft({
          mode: 'interval',
          start,
          finish: start,
          accountingDate: null,
        }),
      ),
    ).toEqual(['finish_after_start']);
  });

  it('requires both interval fields', () => {
    expect(
      validateTicketDraft(
        draft({
          mode: 'interval',
          start: Date.UTC(2026, 10, 28, 10, 0, 0),
          finish: null,
          accountingDate: null,
        }),
      ),
    ).toEqual(['interval_fields_required']);
  });

  it('requires a valid accounting date in date mode', () => {
    expect(validateTicketDraft(draft({ accountingDate: '' }))).toEqual(['accounting_date_required']);
    expect(validateTicketDraft(draft({ accountingDate: '28.11.2026' }))).toEqual([
      'accounting_date_invalid',
    ]);
  });
});

describe('resolveAccountingDate', () => {
  it('derives date from start in interval mode', () => {
    const start = new Date(2026, 4, 17, 9, 15).getTime();
    expect(
      resolveAccountingDate(
        draft({
          mode: 'interval',
          start,
          finish: start + 60_000,
          accountingDate: null,
        }),
      ),
    ).toBe('2026-05-17');
  });

  it('uses manual date in date mode', () => {
    expect(resolveAccountingDate(draft({ accountingDate: '2026-01-02' }))).toBe('2026-01-02');
  });
});

describe('groupTicketsByDay', () => {
  it('returns empty array for empty input', () => {
    expect(groupTicketsByDay([])).toEqual([]);
  });

  it('groups by accounting date descending and sums minutes', () => {
    const sections = groupTicketsByDay([
      { id: '1', accountingDate: '2026-11-27', accountingMinutes: 30 },
      { id: '2', accountingDate: '2026-11-28', accountingMinutes: 45 },
      { id: '3', accountingDate: '2026-11-28', accountingMinutes: 15 },
      { id: '4', accountingDate: '2026-11-26', accountingMinutes: 10 },
    ]);

    expect(sections.map((section) => section.date)).toEqual([
      '2026-11-28',
      '2026-11-27',
      '2026-11-26',
    ]);
    expect(sections[0]).toMatchObject({
      date: '2026-11-28',
      totalMinutes: 60,
    });
    expect(sections[0]?.data.map((ticket) => ticket.id)).toEqual(['2', '3']);
  });
});
