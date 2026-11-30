import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import { newId } from '$lib/id.utils';
import { nowUtcMs } from '$lib/dates.utils';
import {
	checkTagRename,
	normalizeTagColor,
	normalizeTagName,
	randomTagColor,
} from '$lib/tags.utils';
import { db } from './client';
import { tags, ticketTags, tickets } from './schema';

export type TagRow = typeof tags.$inferSelect;

/** Строка экрана тегов: тег + число неудаленных и неархивных тикетов. */
export type TagListRow = TagRow & { ticketCount: number };

/** Запрос для useLiveQuery: все теги (включая архивные) с числом активных тикетов. */
export function allTagsLiveSelect() {
	return db
		.select({
			id: tags.id,
			name: tags.name,
			color: tags.color,
			archivedAt: tags.archivedAt,
			createdAt: tags.createdAt,
			updatedAt: tags.updatedAt,
			ticketCount: sql<number>`count(${tickets.id})`.mapWith(Number),
		})
		.from(tags)
		.leftJoin(ticketTags, eq(ticketTags.tagId, tags.id))
		.leftJoin(
			tickets,
			and(
				eq(tickets.id, ticketTags.ticketId),
				isNull(tickets.deletedAt),
				isNull(tickets.archivedAt),
			),
		)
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
 * Находит тег по нормализованному имени или создает новый со случайным цветом.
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
		color: randomTagColor(),
		archivedAt: null,
		createdAt: now,
		updatedAt: now,
	};
	db.insert(tags).values(row).run();
	return row;
}

/** Создание тега вручную (из экрана тегов). Если цвет не задан — назначается случайный. */
export function createTag(rawName: string, rawColor?: string | null): TagRow {
	const name = normalizeTagName(rawName);
	if (name.length === 0) {
		throw new Error('Введите название тега');
	}

	const existing = db.select().from(tags).where(eq(tags.name, name)).get();
	if (existing) {
		throw new Error(`Тег «${existing.name}» уже существует`);
	}

	const normalizedColor = rawColor === undefined ? randomTagColor() : normalizeTagColor(rawColor);
	if (normalizedColor === undefined) {
		throw new Error('Цвет должен быть в формате #RRGGBB (например #3b82f6)');
	}

	const now = nowUtcMs();
	const row: TagRow = {
		id: newId(),
		name,
		color: normalizedColor,
		archivedAt: null,
		createdAt: now,
		updatedAt: now,
	};
	db.insert(tags).values(row).run();
	return row;
}

/** Возвращает уникальный список ID тегов (может быть пустым). */
export function ensureTagIds(tagIds: string[]): string[] {
	return [...new Set(tagIds)];
}

/** Переименование тега. Если имя занято другим тегом, бросает ошибку. */
export function renameTag(id: string, rawName: string): TagRow {
	const tag = getTagOrThrow(id);
	const allTags = db.select({ id: tags.id, name: tags.name }).from(tags).all();
	const check = checkTagRename(rawName, tag, allTags);

	switch (check.kind) {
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

export function updateTagColor(id: string, rawColor: string | null): TagRow {
	const tag = getTagOrThrow(id);
	const normalized = normalizeTagColor(rawColor);
	if (normalized === undefined) {
		throw new Error('Цвет должен быть в формате #RRGGBB (например #3b82f6)');
	}
	const now = nowUtcMs();
	db.update(tags).set({ color: normalized, updatedAt: now }).where(eq(tags.id, id)).run();
	return { ...tag, color: normalized, updatedAt: now };
}

export function archiveTag(id: string): void {
	getTagOrThrow(id);
	const now = nowUtcMs();
	db.update(tags).set({ archivedAt: now, updatedAt: now }).where(eq(tags.id, id)).run();
}

export function unarchiveTag(id: string): void {
	getTagOrThrow(id);
	db.update(tags).set({ archivedAt: null, updatedAt: nowUtcMs() }).where(eq(tags.id, id)).run();
}

/** Удаление тега и его связок с тикетами. */
export function deleteTag(id: string): void {
	getTagOrThrow(id);
	db.transaction((tx) => {
		tx.delete(ticketTags).where(eq(ticketTags.tagId, id)).run();
		tx.delete(tags).where(eq(tags.id, id)).run();
	});
}
