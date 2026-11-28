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

/** Локальная дата `YYYY-MM-DD` из UTC-ms. */
export function formatDatePart(ms: number): string {
  const date = new Date(ms);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Локальное время `HH:MM` из UTC-ms. */
export function formatTimePart(ms: number): string {
  const date = new Date(ms);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Склеить календарную дату и время дня в один `Date`. */
export function mergeDateAndTime(datePart: Date, timePart: Date): Date {
  const merged = new Date(datePart);
  merged.setHours(timePart.getHours(), timePart.getMinutes(), 0, 0);
  return merged;
}

/** Старт по умолчанию: сейчас, секунды/мс обнулены, минуты на :00 часа. */
export function defaultHourAlignedStartMs(now: Date = new Date()): number {
  const date = new Date(now);
  date.setSeconds(0, 0);
  date.setMinutes(0);
  return date.getTime();
}

/** Финиш по умолчанию: старт + 1 час. */
export function defaultFinishMs(startMs: number): number {
  return startMs + 60 * 60 * 1000;
}
