/**
 * Дата учета в формате `YYYY-MM-DD` по локальному часовому поясу устройства
 * на момент, который передан аргументом. Значение фиксируется при создании
 * тикета и не пересчитывается при смене часового пояса.
 */
export function toAccountingDate(instant: Date): string {
  const year = instant.getFullYear();
  const month = String(instant.getMonth() + 1).padStart(2, '0');
  const day = String(instant.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Текущий момент как UTC-таймстемп в миллисекундах. */
export function nowUtcMs(): number {
  return Date.now();
}

/**
 * Дата учета для тикета с интервалом: вычисляется из старта.
 * `startUtcMs` - UTC-таймстемп в миллисекундах.
 */
export function accountingDateFromStart(startUtcMs: number): string {
  return toAccountingDate(new Date(startUtcMs));
}

const WEEKDAYS_RU = [
  'воскресенье',
  'понедельник',
  'вторник',
  'среда',
  'четверг',
  'пятница',
  'суббота',
] as const;

/** Название дня недели по локальному календарю, например `понедельник`. */
export function weekdayNameRu(instant: Date): string {
  return WEEKDAYS_RU[instant.getDay()]!;
}

/** Подпись с днем недели: `Старт (понедельник)`. */
export function labelWithWeekday(base: string, instant: Date): string {
  return `${base} (${weekdayNameRu(instant)})`;
}

/** Локальная дата из `YYYY-MM-DD` (полдень, чтобы избежать сдвига TZ). */
export function parseAccountingDateLocal(accountingDate: string): Date {
  const [year, month, day] = accountingDate.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12, 0, 0, 0);
}
