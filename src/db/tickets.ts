import { and, desc, eq, inArray, isNull } from 'drizzle-orm';

import { nowUtcMs, toAccountingDate } from '$lib/dates.utils';
import { newId } from '$lib/id.utils';
import {
	accountingDateForInterval,
	resolveIntervalDuration,
	validateIntervalDraft,
	type IntervalDraft,
} from '$lib/intervals.utils';
import { db } from './client';
import {
	addIntervalFromDraft,
	insertInterval,
	listIntervalsForTicket,
	recomputeTicketAggregates,
	updateClosedInterval,
} from './intervals';
import { ensureTagIds } from './tags';
import { tags, ticketTags, tickets } from './schema';

export type TicketRow = typeof tickets.$inferSelect;
export type TagSummary = { id: string; name: string; color: string | null };

export type TicketWithTags = TicketRow & {
	tags: TagSummary[];
};

export type TicketMetaDraft = {
	title?: string | null;
	description?: string | null;
	tagIds: string[];
	/** Эффективное время тикета; если задано — пишется как есть (не пересчитывается из отрезков). */
	accountingMinutes?: number | null;
};

/** Черновик ручного создания: метаданные + первый отрезок. */
export type TicketCreateDraft = TicketMetaDraft & IntervalDraft;

function assertValidInterval(draft: IntervalDraft): void {
	const errors = validateIntervalDraft(draft);
	if (errors.length > 0) {
		throw new Error(`Invalid interval draft: ${errors.join(', ')}`);
	}
}

function normalizeMeta(draft: TicketMetaDraft) {
	return {
		title: draft.title?.trim() ? draft.title.trim() : null,
		description: draft.description?.trim() ? draft.description.trim() : null,
		tagIds: ensureTagIds(draft.tagIds),
	};
}

export function loadTagsForTicketIds(ticketIds: string[]): Map<string, TagSummary[]> {
	const result = new Map<string, TagSummary[]>();
	if (ticketIds.length === 0) {
		return result;
	}

	const rows = db
		.select({
			ticketId: ticketTags.ticketId,
			id: tags.id,
			name: tags.name,
			color: tags.color,
		})
		.from(ticketTags)
		.innerJoin(tags, eq(ticketTags.tagId, tags.id))
		.where(inArray(ticketTags.ticketId, ticketIds))
		.orderBy(tags.name)
		.all();

	for (const row of rows) {
		const list = result.get(row.ticketId) ?? [];
		list.push({ id: row.id, name: row.name, color: row.color });
		result.set(row.ticketId, list);
	}

	return result;
}

export function listTicketsWithTags(): TicketWithTags[] {
	const rows = db
		.select()
		.from(tickets)
		.where(isNull(tickets.deletedAt))
		.orderBy(desc(tickets.accountingDate), desc(tickets.createdAt))
		.all();

	const tagsByTicket = loadTagsForTicketIds(rows.map((row) => row.id));
	return rows.map((row) => ({
		...row,
		tags: tagsByTicket.get(row.id) ?? [],
	}));
}

export function getTicket(id: string): TicketWithTags | null {
	const row = db
		.select()
		.from(tickets)
		.where(and(eq(tickets.id, id), isNull(tickets.deletedAt)))
		.get();

	if (!row) {
		return null;
	}

	const tagsByTicket = loadTagsForTicketIds([row.id]);
	return {
		...row,
		tags: tagsByTicket.get(row.id) ?? [],
	};
}

/** Тикет-заглушка при старте таймера из шапки (без отрезка — отрезок создаёт activeTimer). */
export function createTimerTicketStub(accountingDate: string): TicketWithTags {
	const tagIds = ensureTagIds([]);
	const now = nowUtcMs();
	const id = newId();

	db.transaction((tx) => {
		tx.insert(tickets)
			.values({
				id,
				title: null,
				description: null,
				accountingMinutes: 0,
				accountingDate,
				createdAt: now,
				updatedAt: now,
				deletedAt: null,
			})
			.run();

		if (tagIds.length > 0) {
			tx.insert(ticketTags)
				.values(tagIds.map((tagId) => ({ ticketId: id, tagId })))
				.run();
		}
	});

	const created = getTicket(id);
	if (!created) {
		throw new Error('Failed to read created timer ticket');
	}
	return created;
}

export function updateTicketMeta(id: string, draft: TicketMetaDraft): TicketWithTags {
	const existing = getTicket(id);
	if (!existing) {
		throw new Error(`Ticket not found: ${id}`);
	}

	const meta = normalizeMeta(draft);
	const now = nowUtcMs();
	const patch: {
		title: string | null;
		description: string | null;
		updatedAt: number;
		accountingMinutes?: number;
	} = {
		title: meta.title,
		description: meta.description,
		updatedAt: now,
	};
	if (draft.accountingMinutes != null) {
		if (!Number.isInteger(draft.accountingMinutes) || draft.accountingMinutes < 0) {
			throw new Error('Effective minutes must be a non-negative integer');
		}
		patch.accountingMinutes = draft.accountingMinutes;
	}

	db.transaction((tx) => {
		tx.update(tickets).set(patch).where(eq(tickets.id, id)).run();

		tx.delete(ticketTags).where(eq(ticketTags.ticketId, id)).run();
		if (meta.tagIds.length > 0) {
			tx.insert(ticketTags)
				.values(meta.tagIds.map((tagId) => ({ ticketId: id, tagId })))
				.run();
		}
	});

	const updated = getTicket(id);
	if (!updated) {
		throw new Error('Failed to read updated ticket');
	}
	return updated;
}

/** Создать тикет с несколькими отрезками (черновики из формы create). */
export function createTicketWithIntervals(
	meta: TicketMetaDraft,
	intervalDrafts: IntervalDraft[],
	effectiveMinutes: number,
): TicketWithTags {
	if (intervalDrafts.length === 0) {
		throw new Error('At least one interval is required');
	}
	for (const draft of intervalDrafts) {
		assertValidInterval(draft);
	}
	if (!Number.isInteger(effectiveMinutes) || effectiveMinutes < 0) {
		throw new Error('Effective minutes must be a non-negative integer');
	}

	const normalized = normalizeMeta(meta);
	const now = nowUtcMs();
	const id = newId();
	const first = intervalDrafts[0]!;
	const accountingDate =
		first.mode === 'interval'
			? accountingDateForInterval(first.start ?? null, toAccountingDate(new Date()))
			: first.accountingDate!.trim();

	db.transaction((tx) => {
		tx.insert(tickets)
			.values({
				id,
				title: normalized.title,
				description: normalized.description,
				accountingMinutes: effectiveMinutes,
				accountingDate,
				createdAt: now,
				updatedAt: now,
				deletedAt: null,
			})
			.run();

		if (normalized.tagIds.length > 0) {
			tx.insert(ticketTags)
				.values(normalized.tagIds.map((tagId) => ({ ticketId: id, tagId })))
				.run();
		}
	});

	for (const draft of intervalDrafts) {
		addIntervalFromDraft(id, draft);
	}

	db.update(tickets)
		.set({
			accountingMinutes: effectiveMinutes,
			updatedAt: nowUtcMs(),
		})
		.where(eq(tickets.id, id))
		.run();

	const created = getTicket(id);
	if (!created) {
		throw new Error('Failed to read created ticket');
	}
	return created;
}

export function createTicket(draft: TicketCreateDraft): TicketWithTags {
	assertValidInterval(draft);
	const meta = normalizeMeta(draft);
	const now = nowUtcMs();
	const id = newId();

	const duration = resolveIntervalDuration(draft);
	const start = draft.mode === 'interval' ? (draft.start ?? null) : null;
	const finish = draft.mode === 'interval' ? (draft.finish ?? null) : null;
	const accountingDate =
		draft.mode === 'interval'
			? accountingDateForInterval(start, toAccountingDate(new Date()))
			: draft.accountingDate!.trim();
	const ticketEffective =
		draft.accountingMinutes != null && draft.accountingMinutes >= 0
			? draft.accountingMinutes
			: duration;

	db.transaction((tx) => {
		tx.insert(tickets)
			.values({
				id,
				title: meta.title,
				description: meta.description,
				accountingMinutes: ticketEffective,
				accountingDate,
				createdAt: now,
				updatedAt: now,
				deletedAt: null,
			})
			.run();

		if (meta.tagIds.length > 0) {
			tx.insert(ticketTags)
				.values(meta.tagIds.map((tagId) => ({ ticketId: id, tagId })))
				.run();
		}
	});

	insertInterval({
		ticketId: id,
		start,
		finish,
		accountingMinutes: duration,
		accountingDate,
	});
	recomputeTicketAggregates(id);

	const created = getTicket(id);
	if (!created) {
		throw new Error('Failed to read created ticket');
	}
	return created;
}

/**
 * Обновление метаданных + замена единственного «ручного» набора:
 * если передан intervalDraft и у тикета ровно один закрытый отрезок (или date-only),
 * он обновляется; иначе только meta (отрезки правятся отдельно).
 */
export function updateTicket(
	id: string,
	meta: TicketMetaDraft,
	intervalDraft?: IntervalDraft & { intervalId?: string },
): TicketWithTags {
	updateTicketMeta(id, meta);

	if (intervalDraft) {
		assertValidInterval(intervalDraft);
		const intervals = listIntervalsForTicket(id);
		const targetId = intervalDraft.intervalId ?? intervals[0]?.id;
		if (!targetId) {
			addIntervalFromDraft(id, intervalDraft);
		} else {
			updateClosedInterval(targetId, intervalDraft);
		}
	}

	const updated = getTicket(id);
	if (!updated) {
		throw new Error('Failed to read updated ticket');
	}
	return updated;
}

export function softDeleteTickets(ids: string[]): void {
	if (ids.length === 0) {
		return;
	}
	const now = nowUtcMs();
	db.update(tickets)
		.set({
			deletedAt: now,
			updatedAt: now,
		})
		.where(and(inArray(tickets.id, ids), isNull(tickets.deletedAt)))
		.run();
}

export function softDeleteTicket(id: string): void {
	softDeleteTickets([id]);
}

/** Архивация набора тикетов: скрывает из активного списка, не удаляя данные. */
export function archiveTickets(ids: string[]): void {
	if (ids.length === 0) {
		return;
	}
	const now = nowUtcMs();
	db.update(tickets)
		.set({
			archivedAt: now,
			updatedAt: now,
		})
		.where(and(inArray(tickets.id, ids), isNull(tickets.deletedAt)))
		.run();
}

export function unarchiveTickets(ids: string[]): void {
	if (ids.length === 0) {
		return;
	}
	const now = nowUtcMs();
	db.update(tickets)
		.set({
			archivedAt: null,
			updatedAt: now,
		})
		.where(and(inArray(tickets.id, ids), isNull(tickets.deletedAt)))
		.run();
}

/** Запрос для useLiveQuery: все неудаленные тикеты (включая архивные; архив фильтрует UI). */
export function ticketsLiveSelect() {
	return db
		.select()
		.from(tickets)
		.where(isNull(tickets.deletedAt))
		.orderBy(desc(tickets.accountingDate), desc(tickets.createdAt));
}
