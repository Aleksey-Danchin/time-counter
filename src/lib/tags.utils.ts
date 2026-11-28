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
