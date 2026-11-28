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
