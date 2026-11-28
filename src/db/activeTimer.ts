import { eq } from 'drizzle-orm';

import { accountingDateFromStart, nowUtcMs } from '$lib/dates.utils';
import type { TicketDraft } from '$lib/tickets.utils';
import { db } from './client';
import { activeTimer, tickets } from './schema';
import {
  createDraftTicket,
  getTicket,
  softDeleteTicket,
  updateTicket,
  type TicketWithTags,
} from './tickets';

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
 * Старт таймера: черновик тикета + строка active_timer.
 * Если таймер уже идёт — ошибка.
 */
export function startTimer(startedAt: number = nowUtcMs()): ActiveTimerWithTicket {
  if (getActiveTimer()) {
    throw new Error('Timer already running');
  }

  const draft = createDraftTicket(startedAt);
  db.insert(activeTimer)
    .values({
      id: TIMER_ROW_ID,
      startedAt,
      ticketId: draft.id,
    })
    .run();

  const started = getActiveTimerWithTicket();
  if (!started) {
    throw new Error('Failed to read started timer');
  }
  return started;
}

/** Отмена таймера: мягкое удаление черновика и очистка active_timer. */
export function cancelTimer(): void {
  const timer = getActiveTimer();
  if (!timer) {
    return;
  }
  softDeleteTicket(timer.ticketId);
  clearActiveTimer();
}

/**
 * Обновляет старт таймера и черновика (включая accountingDate).
 * `startedAt` не должен быть в будущем относительно «сейчас» сильнее чем на минуту —
 * жёсткой проверки нет: UI не даёт выбрать финиш раньше; стоп всё равно проверит finish > start.
 */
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

    tx.update(tickets)
      .set({
        start: startedAt,
        accountingDate,
        updatedAt: now,
      })
      .where(eq(tickets.id, timer.ticketId))
      .run();
  });

  const updated = getActiveTimerWithTicket();
  if (!updated) {
    throw new Error('Failed to read updated timer');
  }
  return updated;
}

/**
 * Завершение таймера: полная валидация тикета, сохранение, очистка active_timer.
 */
export function completeTimerTicket(ticketId: string, draft: TicketDraft): TicketWithTags {
  const timer = getActiveTimer();
  if (!timer || timer.ticketId !== ticketId) {
    throw new Error('No active timer for this ticket');
  }

  const updated = updateTicket(ticketId, draft);
  clearActiveTimer();
  return updated;
}
