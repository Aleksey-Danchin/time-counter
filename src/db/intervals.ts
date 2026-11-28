import { asc, eq } from 'drizzle-orm';

import { nowUtcMs, toAccountingDate } from '$lib/dates.utils';
import { newId } from '$lib/id.utils';
import {
  accountingDateForInterval,
  resolveTicketAccountingDate,
  sumIntervalMinutes,
  validateIntervalDraft,
  type IntervalDraft,
} from '$lib/intervals.utils';
import { db } from './client';
import { ticketIntervals, tickets } from './schema';

export type IntervalRow = typeof ticketIntervals.$inferSelect;

export function listIntervalsForTicket(ticketId: string): IntervalRow[] {
  return db
    .select()
    .from(ticketIntervals)
    .where(eq(ticketIntervals.ticketId, ticketId))
    .orderBy(asc(ticketIntervals.createdAt))
    .all();
}

export function getInterval(id: string): IntervalRow | null {
  return db.select().from(ticketIntervals).where(eq(ticketIntervals.id, id)).get() ?? null;
}

export function recomputeTicketAggregates(ticketId: string): void {
  const intervals = listIntervalsForTicket(ticketId);
  const accountingMinutes = sumIntervalMinutes(intervals);
  const accountingDate =
    resolveTicketAccountingDate(intervals) ?? toAccountingDate(new Date());
  const now = nowUtcMs();

  db.update(tickets)
    .set({
      accountingMinutes,
      accountingDate,
      updatedAt: now,
    })
    .where(eq(tickets.id, ticketId))
    .run();
}

export type CreateIntervalInput = {
  ticketId: string;
  start: number | null;
  finish: number | null;
  accountingMinutes: number;
  accountingDate: string;
};

export function insertInterval(input: CreateIntervalInput): IntervalRow {
  const now = nowUtcMs();
  const row: IntervalRow = {
    id: newId(),
    ticketId: input.ticketId,
    start: input.start,
    finish: input.finish,
    accountingMinutes: input.accountingMinutes,
    accountingDate: input.accountingDate,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(ticketIntervals).values(row).run();
  return row;
}

/** Открытый отрезок для таймера (finish = null, minutes = 0). */
export function createOpenInterval(ticketId: string, startedAt: number): IntervalRow {
  return insertInterval({
    ticketId,
    start: startedAt,
    finish: null,
    accountingMinutes: 0,
    accountingDate: accountingDateForInterval(startedAt, toAccountingDate(new Date(startedAt))),
  });
}

export function closeInterval(
  intervalId: string,
  finish: number,
  accountingMinutes: number,
): IntervalRow {
  const existing = getInterval(intervalId);
  if (!existing) {
    throw new Error(`Interval not found: ${intervalId}`);
  }
  if (existing.finish != null) {
    throw new Error(`Interval already closed: ${intervalId}`);
  }

  const now = nowUtcMs();
  const accountingDate = accountingDateForInterval(existing.start, existing.accountingDate);

  db.update(ticketIntervals)
    .set({
      finish,
      accountingMinutes,
      accountingDate,
      updatedAt: now,
    })
    .where(eq(ticketIntervals.id, intervalId))
    .run();

  const updated = getInterval(intervalId);
  if (!updated) {
    throw new Error('Failed to read closed interval');
  }
  return updated;
}

export function deleteInterval(intervalId: string): void {
  db.delete(ticketIntervals).where(eq(ticketIntervals.id, intervalId)).run();
}

/** Обновить только эффективные минуты (в т.ч. у открытого отрезка). */
export function patchIntervalMinutes(intervalId: string, accountingMinutes: number): void {
  if (!Number.isInteger(accountingMinutes) || accountingMinutes < 0) {
    throw new Error('Minutes must be a non-negative integer');
  }
  const existing = getInterval(intervalId);
  if (!existing) {
    throw new Error(`Interval not found: ${intervalId}`);
  }
  db.update(ticketIntervals)
    .set({
      accountingMinutes,
      updatedAt: nowUtcMs(),
    })
    .where(eq(ticketIntervals.id, intervalId))
    .run();
  recomputeTicketAggregates(existing.ticketId);
}

export function addIntervalFromDraft(ticketId: string, draft: IntervalDraft): IntervalRow {
  const errors = validateIntervalDraft(draft);
  if (errors.length > 0) {
    throw new Error(`Invalid interval draft: ${errors.join(', ')}`);
  }

  const accountingMinutes = draft.accountingMinutes!;
  if (draft.mode === 'interval') {
    const start = draft.start!;
    const finish = draft.finish!;
    const row = insertInterval({
      ticketId,
      start,
      finish,
      accountingMinutes,
      accountingDate: accountingDateForInterval(start, toAccountingDate(new Date(start))),
    });
    recomputeTicketAggregates(ticketId);
    return row;
  }

  const accountingDate = draft.accountingDate!.trim();
  const row = insertInterval({
    ticketId,
    start: null,
    finish: null,
    accountingMinutes,
    accountingDate,
  });
  recomputeTicketAggregates(ticketId);
  return row;
}

export function updateClosedInterval(
  intervalId: string,
  draft: IntervalDraft,
): IntervalRow {
  const existing = getInterval(intervalId);
  if (!existing) {
    throw new Error(`Interval not found: ${intervalId}`);
  }
  if (existing.finish == null && existing.start != null) {
    throw new Error(`Cannot edit open interval: ${intervalId}`);
  }

  const errors = validateIntervalDraft(draft);
  if (errors.length > 0) {
    throw new Error(`Invalid interval draft: ${errors.join(', ')}`);
  }

  const now = nowUtcMs();
  const accountingMinutes = draft.accountingMinutes!;

  if (draft.mode === 'interval') {
    const start = draft.start!;
    const finish = draft.finish!;
    db.update(ticketIntervals)
      .set({
        start,
        finish,
        accountingMinutes,
        accountingDate: accountingDateForInterval(start, existing.accountingDate),
        updatedAt: now,
      })
      .where(eq(ticketIntervals.id, intervalId))
      .run();
  } else {
    db.update(ticketIntervals)
      .set({
        start: null,
        finish: null,
        accountingMinutes,
        accountingDate: draft.accountingDate!.trim(),
        updatedAt: now,
      })
      .where(eq(ticketIntervals.id, intervalId))
      .run();
  }

  recomputeTicketAggregates(existing.ticketId);
  const updated = getInterval(intervalId);
  if (!updated) {
    throw new Error('Failed to read updated interval');
  }
  return updated;
}
