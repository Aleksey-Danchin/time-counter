import type { TagSummary } from '$db/tickets';

/** Заголовок строки списка: title → первый тег → «Без названия». */
export function displayTicketTitle(title: string | null, tags: TagSummary[]): string {
  const trimmed = title?.trim();
  if (trimmed) {
    return trimmed;
  }
  if (tags.length > 0) {
    return tags[0]!.name;
  }
  return 'Без названия';
}
