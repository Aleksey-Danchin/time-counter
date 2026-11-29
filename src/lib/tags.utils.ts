/** Тег по умолчанию, если при сохранении тикета не выбран ни один тег. */
export const NO_TAG_NAME = 'no tag';

/**
 * Нормализация названия тега: trim, схлопывание внутренних пробелов, нижний регистр.
 * Пустая строка после нормализации недопустима как имя тега.
 */
export function normalizeTagName(input: string): string {
	return input.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Подсказки: исключает уже выбранные, фильтрует по подстроке нормализованного имени. */
export function filterTagSuggestions<T extends { id: string; name: string }>(
	tags: T[],
	query: string,
	selectedIds: string[],
): T[] {
	const excluded = new Set(selectedIds);
	const normalizedQuery = normalizeTagName(query);
	return tags.filter((tag) => {
		if (excluded.has(tag.id)) {
			return false;
		}
		if (normalizedQuery.length === 0) {
			return true;
		}
		return tag.name.includes(normalizedQuery);
	});
}

/** Можно ли создать новый тег из строки ввода (не пусто и нет точного совпадения). */
export function canCreateTagFromQuery(query: string, existingTags: { name: string }[]): boolean {
	const normalized = normalizeTagName(query);
	if (normalized.length === 0) {
		return false;
	}
	return !existingTags.some((tag) => tag.name === normalized);
}

/** Системный тег `no tag` нельзя переименовывать и архивировать. */
export function isProtectedTagName(name: string): boolean {
	return normalizeTagName(name) === NO_TAG_NAME;
}

export type TagRenameCheck =
	| { kind: 'protected' }
	| { kind: 'empty' }
	| { kind: 'unchanged' }
	| { kind: 'conflict'; targetId: string; targetName: string }
	| { kind: 'ok'; name: string };

/**
 * Проверка переименования тега. `allTags` — все теги, включая архивные:
 * имя уникально, поэтому занятое имя архивного тега тоже конфликт (его можно объединить).
 */
export function checkTagRename(
	rawName: string,
	tag: { id: string; name: string },
	allTags: { id: string; name: string }[],
): TagRenameCheck {
	if (isProtectedTagName(tag.name)) {
		return { kind: 'protected' };
	}
	const name = normalizeTagName(rawName);
	if (name.length === 0) {
		return { kind: 'empty' };
	}
	if (name === tag.name) {
		return { kind: 'unchanged' };
	}
	const conflict = allTags.find((other) => other.id !== tag.id && other.name === name);
	if (conflict) {
		return { kind: 'conflict', targetId: conflict.id, targetName: conflict.name };
	}
	return { kind: 'ok', name };
}

/**
 * Тикеты, которым нужно добавить связку с целевым тегом при объединении:
 * у тех, где целевого тега еще нет (иначе нарушился бы PK `ticket_tags`).
 */
export function ticketIdsNeedingTargetLink(
	sourceTicketIds: string[],
	targetTicketIds: string[],
): string[] {
	const alreadyLinked = new Set(targetTicketIds);
	return [...new Set(sourceTicketIds)].filter((ticketId) => !alreadyLinked.has(ticketId));
}
