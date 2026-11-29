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

export type TagRenameCheck =
	| { kind: 'empty' }
	| { kind: 'unchanged' }
	| { kind: 'conflict'; targetId: string; targetName: string }
	| { kind: 'ok'; name: string };

/**
 * Проверка переименования тега. `allTags` — все теги, включая архивные:
 * имя уникально, поэтому занятое имя архивного тега тоже конфликт.
 */
export function checkTagRename(
	rawName: string,
	tag: { id: string; name: string },
	allTags: { id: string; name: string }[],
): TagRenameCheck {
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

/** Стандартная палитра цветов для тегов. */
export const TAG_COLOR_PRESETS: readonly string[] = [
	'#ef4444',
	'#f97316',
	'#f59e0b',
	'#84cc16',
	'#10b981',
	'#06b6d4',
	'#3b82f6',
	'#6366f1',
	'#8b5cf6',
	'#ec4899',
	'#6b7280',
	'#111827',
];

const HEX_SHORT_RE = /^#?([0-9a-f]{3})$/i;
const HEX_FULL_RE = /^#?([0-9a-f]{6})$/i;

/**
 * Нормализация hex-цвета тега (`#abc`, `abc`, `#aabbcc`, `AABBCC`) к `#rrggbb` в нижнем регистре.
 * Пустая строка -> `null`. Невалидная строка -> `undefined`.
 */
export function normalizeTagColor(input: string | null | undefined): string | null | undefined {
	if (input == null) {
		return null;
	}
	const trimmed = input.trim();
	if (trimmed.length === 0) {
		return null;
	}
	const fullMatch = HEX_FULL_RE.exec(trimmed);
	if (fullMatch) {
		return `#${fullMatch[1]!.toLowerCase()}`;
	}
	const shortMatch = HEX_SHORT_RE.exec(trimmed);
	if (shortMatch) {
		const [r, g, b] = shortMatch[1]!.toLowerCase().split('');
		return `#${r}${r}${g}${g}${b}${b}`;
	}
	return undefined;
}

/** Случайный цвет из стандартной палитры. */
export function randomTagColor(rng: () => number = Math.random): string {
	const index = Math.floor(rng() * TAG_COLOR_PRESETS.length) % TAG_COLOR_PRESETS.length;
	return TAG_COLOR_PRESETS[index]!;
}
