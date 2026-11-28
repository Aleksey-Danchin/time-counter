import { eq } from 'drizzle-orm';

import { accountingDateFromStart, nowUtcMs } from '$lib/dates.utils';
import { physicalMinutes } from '$lib/tickets.utils';
import { db } from './client';
import {
  closeInterval,
  createOpenInterval,
  deleteInterval,
  getInterval,
  listIntervalsForTicket,
  recomputeTicketAggregates,
} from './intervals';
import { activeTimer, ticketIntervals, tickets } from './schema';
import { createTimerTicketStub, getTicket, type TicketWithTags } from './tickets';

export type ActiveTimerRow = typeof activeTimer.$inferSelect;

export type ActiveTimerWithTicket = ActiveTimerRow & {
  ticket: TicketWithTags;
};

const TIMER_ROW_ID = 1;

export function getActiveTimer(): ActiveTimerRow | null {
  return db.select().from(activeTimer).where(eq(activeTimer.id, TIMER_ROW_ID)).get() ?? null;
}

export function getActiveTimerWithTicket(): ActiveTimerWithTicket | null {
  const timer = getActiveTimer();
  if (!timer) {
    return null;
  }
  const ticket = getTicket(timer.ticketId);
  if (!ticket) {
    return null;
  }
  return { ...timer, ticket };
}

/** Запрос для useLiveQuery шапки таймера. */
export function activeTimerLiveSelect() {
  return db.select().from(activeTimer).where(eq(activeTimer.id, TIMER_ROW_ID));
}

export function clearActiveTimer(): void {
  db.delete(activeTimer).where(eq(activeTimer.id, TIMER_ROW_ID)).run();
}

/**
 * Старт из шапки: новый тикет + открытый отрезок + active_timer.
 * Без навигации — вызывает UI.
 */
export function startTimer(startedAt: number = nowUtcMs()): ActiveTimerWithTicket {
  if (getActiveTimer()) {
    throw new Error('Timer already running');
  }

  const accountingDate = accountingDateFromStart(startedAt);
  const ticket = createTimerTicketStub(accountingDate);
  const interval = createOpenInterval(ticket.id, startedAt);

  db.insert(activeTimer)
    .values({
      id: TIMER_ROW_ID,
      startedAt,
      ticketId: ticket.id,
      intervalId: interval.id,
    })
    .run();

  recomputeTicketAggregates(ticket.id);

  const started = getActiveTimerWithTicket();
  if (!started) {
    throw new Error('Failed to read started timer');
  }
  return started;
}

/** Старт на существующем тикете: новый открытый отрезок. */
export function startTimerOnTicket(
  ticketId: string,
  startedAt: number = nowUtcMs(),
): ActiveTimerWithTicket {
  if (getActiveTimer()) {
    throw new Error('Timer already running');
  }

  const ticket = getTicket(ticketId);
  if (!ticket) {
    throw new Error(`Ticket not found: ${ticketId}`);
  }

  const interval = createOpenInterval(ticketId, startedAt);
  db.insert(activeTimer)
    .values({
      id: TIMER_ROW_ID,
      startedAt,
      ticketId,
      intervalId: interval.id,
    })
    .run();

  recomputeTicketAggregates(ticketId);

  const started = getActiveTimerWithTicket();
  if (!started) {
    throw new Error('Failed to read started timer');
  }
  return started;
}

/**
 * Тихий стоп: закрыть отрезок, минуты = физические (если были 0), очистить таймер.
 */
export function stopTimer(finishAt: number = nowUtcMs()): TicketWithTags {
  const timer = getActiveTimer();
  if (!timer) {
    throw new Error('No active timer');
  }

  const interval = getInterval(timer.intervalId);
  if (!interval) {
    clearActiveTimer();
    throw new Error(`Active interval not found: ${timer.intervalId}`);
  }

  const start = interval.start ?? timer.startedAt;
  const physical = physicalMinutes(start, finishAt) ?? 0;
  const minutes =
    interval.accountingMinutes > 0 ? interval.accountingMinutes : Math.max(physical, 0);

  closeInterval(timer.intervalId, finishAt, minutes);
  clearActiveTimer();
  recomputeTicketAggregates(timer.ticketId);

  const ticket = getTicket(timer.ticketId);
  if (!ticket) {
    throw new Error('Failed to read ticket after stop');
  }
  return ticket;
}

/**
 * Отмена открытого отрезка без записи времени.
 * Тикет не удаляется (даже если отрезков не осталось).
 */
export function cancelOpenInterval(): void {
  const timer = getActiveTimer();
  if (!timer) {
    return;
  }

  deleteInterval(timer.intervalId);
  clearActiveTimer();
  recomputeTicketAggregates(timer.ticketId);
}

/** Обновить старт текущего открытого отрезка и active_timer.startedAt. */
export function updateTimerStart(startedAt: number): ActiveTimerWithTicket {
  const timer = getActiveTimer();
  if (!timer) {
    throw new Error('No active timer');
  }

  const accountingDate = accountingDateFromStart(startedAt);
  const now = nowUtcMs();

  db.transaction((tx) => {
    tx.update(activeTimer)
      .set({ startedAt })
      .where(eq(activeTimer.id, TIMER_ROW_ID))
      .run();

    tx.update(ticketIntervals)
      .set({
        start: startedAt,
        accountingDate,
        updatedAt: now,
      })
      .where(eq(ticketIntervals.id, timer.intervalId))
      .run();

    tx.update(tickets)
      .set({
        accountingDate,
        updatedAt: now,
      })
      .where(eq(tickets.id, timer.ticketId))
      .run();
  });

  recomputeTicketAggregates(timer.ticketId);

  const updated = getActiveTimerWithTicket();
  if (!updated) {
    throw new Error('Failed to read updated timer');
  }
  return updated;
}

export function isTicketRunning(ticketId: string): boolean {
  const timer = getActiveTimer();
  return timer?.ticketId === ticketId;
}

export function ticketHasOpenInterval(ticketId: string): boolean {
  return listIntervalsForTicket(ticketId).some(
    (interval) => interval.start != null && interval.finish == null,
  );
}
