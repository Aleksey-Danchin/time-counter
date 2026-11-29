import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import { newId } from '$lib/id.utils';
import { nowUtcMs } from '$lib/dates.utils';
import {
	NO_TAG_NAME,
	checkTagRename,
	isProtectedTagName,
	normalizeTagName,
	ticketIdsNeedingTargetLink,
} from '$lib/tags.utils';
import { db } from './client';
import { tags, ticketTags, tickets } from './schema';

export type TagRow = typeof tags.$inferSelect;

/** Строка экрана тегов: тег + число неудаленных тикетов. */
export type TagListRow = TagRow & { ticketCount: number };

/** Запрос для useLiveQuery: все теги (включая архивные) с числом тикетов. */
export function allTagsLiveSelect() {
	return db
		.select({
			id: tags.id,
			name: tags.name,
			archivedAt: tags.archivedAt,
			createdAt: tags.createdAt,
			updatedAt: tags.updatedAt,
			ticketCount: sql<number>`count(${tickets.id})`.mapWith(Number),
		})
		.from(tags)
		.leftJoin(ticketTags, eq(ticketTags.tagId, tags.id))
		.leftJoin(tickets, and(eq(tickets.id, ticketTags.ticketId), isNull(tickets.deletedAt)))
		.groupBy(tags.id)
		.orderBy(asc(tags.name));
}

export function listAllTags(): TagListRow[] {
	return allTagsLiveSelect().all();
}

export function listActiveTags(): TagRow[] {
	return db.select().from(tags).where(isNull(tags.archivedAt)).orderBy(asc(tags.name)).all();
}

function getTagOrThrow(id: string): TagRow {
	const tag = db.select().from(tags).where(eq(tags.id, id)).get();
	if (!tag) {
		throw new Error('Тег не найден');
	}
	return tag;
}

/**
 * Находит тег по нормализованному имени или создает новый.
 * Архивный тег с таким именем восстанавливается, а не дублируется (уникальность по `name`).
 */
export function findOrCreateTag(rawName: string): TagRow {
	const name = normalizeTagName(rawName);
	if (name.length === 0) {
		throw new Error('Tag name must not be empty');
	}

	const existing = db.select().from(tags).where(eq(tags.name, name)).get();
	if (existing) {
		if (existing.archivedAt == null) {
			return existing;
		}
		const now = nowUtcMs();
		db.update(tags).set({ archivedAt: null, updatedAt: now }).where(eq(tags.id, existing.id)).run();
		return { ...existing, archivedAt: null, updatedAt: now };
	}

	const now = nowUtcMs();
	const row: TagRow = {
		id: newId(),
		name,
		archivedAt: null,
		createdAt: now,
		updatedAt: now,
	};
	db.insert(tags).values(row).run();
	return row;
}

/** Если теги не выбраны — подставляет системный тег `no tag`. */
export function ensureTagIds(tagIds: string[]): string[] {
	if (tagIds.length > 0) {
		return tagIds;
	}
	return [findOrCreateTag(NO_TAG_NAME).id];
}

/**
 * Переименование тега. Если имя занято другим тегом, бросает ошибку:
 * UI должен предложить объединение через `mergeTags`.
 */
export function renameTag(id: string, rawName: string): TagRow {
	const tag = getTagOrThrow(id);
	const allTags = db.select({ id: tags.id, name: tags.name }).from(tags).all();
	const check = checkTagRename(rawName, tag, allTags);

	switch (check.kind) {
		case 'protected':
			throw new Error('Системный тег нельзя переименовать');
		case 'empty':
			throw new Error('Название тега не может быть пустым');
		case 'unchanged':
			return tag;
		case 'conflict':
			throw new Error(`Тег «${check.targetName}» уже существует`);
		case 'ok': {
			const now = nowUtcMs();
			db.update(tags).set({ name: check.name, updatedAt: now }).where(eq(tags.id, id)).run();
			return { ...tag, name: check.name, updatedAt: now };
		}
	}
}

export function archiveTag(id: string): void {
	const tag = getTagOrThrow(id);
	if (isProtectedTagName(tag.name)) {
		throw new Error('Системный тег нельзя архивировать');
	}
	const now = nowUtcMs();
	db.update(tags).set({ archivedAt: now, updatedAt: now }).where(eq(tags.id, id)).run();
}

export function unarchiveTag(id: string): void {
	getTagOrThrow(id);
	db.update(tags).set({ archivedAt: null, updatedAt: nowUtcMs() }).where(eq(tags.id, id)).run();
}

/**
 * Объединение: все тикеты исходного тега получают целевой, исходный тег удаляется.
 * Дубли связок не создаются (см. `ticketIdsNeedingTargetLink`).
 */
export function mergeTags(sourceId: string, targetId: string): void {
	if (sourceId === targetId) {
		throw new Error('Нельзя объединить тег с самим собой');
	}

	db.transaction((tx) => {
		const source = tx.select().from(tags).where(eq(tags.id, sourceId)).get();
		const target = tx.select().from(tags).where(eq(tags.id, targetId)).get();
		if (!source || !target) {
			throw new Error('Тег не найден');
		}

		const sourceTicketIds = tx
			.select({ ticketId: ticketTags.ticketId })
			.from(ticketTags)
			.where(eq(ticketTags.tagId, sourceId))
			.all()
			.map((row) => row.ticketId);

		const targetTicketIds = tx
			.select({ ticketId: ticketTags.ticketId })
			.from(ticketTags)
			.where(eq(ticketTags.tagId, targetId))
			.all()
			.map((row) => row.ticketId);

		const toLink = ticketIdsNeedingTargetLink(sourceTicketIds, targetTicketIds);
		if (toLink.length > 0) {
			tx.insert(ticketTags)
				.values(toLink.map((ticketId) => ({ ticketId, tagId: targetId })))
				.run();
		}

		tx.delete(ticketTags).where(eq(ticketTags.tagId, sourceId)).run();
		tx.delete(tags).where(eq(tags.id, sourceId)).run();
		tx.update(tags).set({ updatedAt: nowUtcMs() }).where(eq(tags.id, targetId)).run();
	});
}
