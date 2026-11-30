import { eq } from 'drizzle-orm';

import { accountingDateFromStart, nowUtcMs } from '$lib/dates.utils';
import { newId } from '$lib/id.utils';
import { physicalMinutes } from '$lib/tickets.utils';
import { db } from './client';
import {
	closeInterval,
	createOpenInterval,
	deleteInterval,
	getInterval,
	recomputeTicketAggregates,
} from './intervals';
import { activeTimer, ticketIntervals, tickets } from './schema';
import { createTimerTicketStub, getTicket, type TicketWithTags } from './tickets';

export type ActiveTimerRow = typeof activeTimer.$inferSelect;

export type ActiveTimerWithTicket = ActiveTimerRow & {
	ticket: TicketWithTags;
};

export function listActiveTimers(): ActiveTimerRow[] {
	return db.select().from(activeTimer).all();
}

export function getActiveTimerForTicket(ticketId: string): ActiveTimerRow | null {
	return db.select().from(activeTimer).where(eq(activeTimer.ticketId, ticketId)).get() ?? null;
}

/** @deprecated Используйте getActiveTimerForTicket или listActiveTimers. */
export function getActiveTimer(): ActiveTimerRow | null {
	const rows = listActiveTimers();
	return rows[0] ?? null;
}

export function getActiveTimerWithTicket(ticketId?: string): ActiveTimerWithTicket | null {
	const timer = ticketId ? getActiveTimerForTicket(ticketId) : getActiveTimer();
	if (!timer) {
		return null;
	}
	const ticket = getTicket(timer.ticketId);
	if (!ticket) {
		return null;
	}
	return { ...timer, ticket };
}

/** Запрос для useLiveQuery всех активных таймеров. */
export function activeTimerLiveSelect() {
	return db.select().from(activeTimer);
}

export function clearActiveTimerForTicket(ticketId: string): void {
	db.delete(activeTimer).where(eq(activeTimer.ticketId, ticketId)).run();
}

/**
 * Старт из шапки: новый тикет + открытый отрезок + active_timer.
 * Не блокируется другими таймерами.
 */
export function startTimer(startedAt: number = nowUtcMs()): ActiveTimerWithTicket {
	const accountingDate = accountingDateFromStart(startedAt);
	const ticket = createTimerTicketStub(accountingDate);
	const interval = createOpenInterval(ticket.id, startedAt);

	db.insert(activeTimer)
		.values({
			id: newId(),
			startedAt,
			ticketId: ticket.id,
			intervalId: interval.id,
		})
		.run();

	recomputeTicketAggregates(ticket.id);

	const started = getActiveTimerWithTicket(ticket.id);
	if (!started) {
		throw new Error('Failed to read started timer');
	}
	return started;
}

/** Старт на существующем тикете: ошибка, если на этом тикете уже идёт таймер. */
export function startTimerOnTicket(
	ticketId: string,
	startedAt: number = nowUtcMs(),
): ActiveTimerWithTicket {
	if (getActiveTimerForTicket(ticketId)) {
		throw new Error('Timer already running on this ticket');
	}

	const ticket = getTicket(ticketId);
	if (!ticket) {
		throw new Error(`Ticket not found: ${ticketId}`);
	}

	const interval = createOpenInterval(ticketId, startedAt);
	db.insert(activeTimer)
		.values({
			id: newId(),
			startedAt,
			ticketId,
			intervalId: interval.id,
		})
		.run();

	recomputeTicketAggregates(ticketId);

	const started = getActiveTimerWithTicket(ticketId);
	if (!started) {
		throw new Error('Failed to read started timer');
	}
	return started;
}

/**
 * Тихий стоп конкретного тикета.
 * Без ticketId — стоп единственного активного (для шапки при count===1).
 */
export function stopTimer(ticketId?: string, finishAt: number = nowUtcMs()): TicketWithTags {
	const timer =
		ticketId != null
			? getActiveTimerForTicket(ticketId)
			: listActiveTimers().length === 1
				? listActiveTimers()[0]!
				: null;

	if (!timer) {
		throw new Error('No active timer');
	}

	const interval = getInterval(timer.intervalId);
	if (!interval) {
		clearActiveTimerForTicket(timer.ticketId);
		throw new Error(`Active interval not found: ${timer.intervalId}`);
	}

	const start = interval.start ?? timer.startedAt;
	const duration = physicalMinutes(start, finishAt) ?? 0;

	closeInterval(timer.intervalId, finishAt, duration);
	clearActiveTimerForTicket(timer.ticketId);

	const before = getTicket(timer.ticketId);
	if (!before) {
		throw new Error('Failed to read ticket after stop');
	}

	// К эффективному времени тикета прибавляем длительность только что остановленного отрезка.
	db.update(tickets)
		.set({
			accountingMinutes: before.accountingMinutes + duration,
			updatedAt: nowUtcMs(),
		})
		.where(eq(tickets.id, timer.ticketId))
		.run();

	recomputeTicketAggregates(timer.ticketId);

	const ticket = getTicket(timer.ticketId);
	if (!ticket) {
		throw new Error('Failed to read ticket after stop');
	}
	return ticket;
}

/** Отмена открытого отрезка тикета без записи времени. */
export function cancelOpenInterval(ticketId: string): void {
	const timer = getActiveTimerForTicket(ticketId);
	if (!timer) {
		return;
	}

	deleteInterval(timer.intervalId);
	clearActiveTimerForTicket(ticketId);
	recomputeTicketAggregates(ticketId);
}

/** Обновить старт открытого отрезка тикета. */
export function updateTimerStart(ticketId: string, startedAt: number): ActiveTimerWithTicket {
	const timer = getActiveTimerForTicket(ticketId);
	if (!timer) {
		throw new Error('No active timer');
	}

	const accountingDate = accountingDateFromStart(startedAt);
	const now = nowUtcMs();

	db.transaction((tx) => {
		tx.update(activeTimer).set({ startedAt }).where(eq(activeTimer.ticketId, ticketId)).run();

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
			.where(eq(tickets.id, ticketId))
			.run();
	});

	recomputeTicketAggregates(ticketId);

	const updated = getActiveTimerWithTicket(ticketId);
	if (!updated) {
		throw new Error('Failed to read updated timer');
	}
	return updated;
}

export function isTicketRunning(ticketId: string): boolean {
	return getActiveTimerForTicket(ticketId) != null;
}
