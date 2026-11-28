/**
 * Парсинг времени учета. Принимает:
 * - `1:30` (часы:минуты)
 * - голое число `90` — минуты
 * - `90 мин` / `95 минут` / `1 минута` / `2 минуты`
 * - `1 ч` / `1 час` / `2 часа` / `5 часов` и смешанное `1 ч 30 мин`
 * - выражения с `+` / `-`: `10 - 5`, `1 час - 15 мин`, `1:30 + 15`
 *
 * Возвращает целое число минут ≥ 0 или `null`, если строка не распознана.
 */

const HOUR_UNIT = String.raw`ч(?:ас(?:а|ов)?)?`;
const MINUTE_UNIT = String.raw`мин(?:ут(?:а|ы)?)?\.?`;

/** Один операнд выражения (без +/−). */
export function parseMinutesTerm(input: string): number | null {
  const value = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (value.length === 0) {
    return null;
  }

  const clock = /^(\d+):(\d{1,2})$/.exec(value);
  if (clock) {
    const hours = Number(clock[1]);
    const minutes = Number(clock[2]);
    if (minutes > 59) {
      return null;
    }
    return hours * 60 + minutes;
  }

  const bare = /^(\d+)$/.exec(value);
  if (bare) {
    return Number(bare[1]);
  }

  const hoursAndMinutes = new RegExp(
    `^(\\d+)\\s*${HOUR_UNIT}(?:\\s*(\\d+)\\s*${MINUTE_UNIT})?$`,
  ).exec(value);
  if (hoursAndMinutes) {
    const hours = Number(hoursAndMinutes[1]);
    const minutes = hoursAndMinutes[2] === undefined ? 0 : Number(hoursAndMinutes[2]);
    if (minutes > 59) {
      return null;
    }
    return hours * 60 + minutes;
  }

  const onlyMinutes = new RegExp(`^(\\d+)\\s*${MINUTE_UNIT}$`).exec(value);
  if (onlyMinutes) {
    return Number(onlyMinutes[1]);
  }

  return null;
}

/**
 * Разбирает строку времени учета, включая суммы и разности операндов.
 * Отрицательный итог считается ошибкой (`null`).
 */
export function parseMinutes(input: string): number | null {
  const value = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (value.length === 0) {
    return null;
  }

  // Разбиваем по +/−, сохраняя операторы. "10 - 5" -> ["10", "-", "5"]
  const segments = value
    .split(/([+-])/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (segments.length === 0) {
    return null;
  }

  // Ведущий оператор не допускаем (нет унарного минуса).
  if (segments[0] === '+' || segments[0] === '-') {
    return null;
  }

  let total = parseMinutesTerm(segments[0]!);
  if (total == null) {
    return null;
  }

  for (let index = 1; index < segments.length; index += 2) {
    const operator = segments[index];
    const term = segments[index + 1];
    if ((operator !== '+' && operator !== '-') || term == null) {
      return null;
    }
    const minutes = parseMinutesTerm(term);
    if (minutes == null) {
      return null;
    }
    total = operator === '+' ? total + minutes : total - minutes;
  }

  if (!Number.isInteger(total) || total < 0) {
    return null;
  }

  return total;
}

/**
 * Форматирование минут: `90` -> `1 ч 30 мин`, `60` -> `1 ч`, `45` -> `45 мин`, `0` -> `0 мин`.
 * Отрицательные и нецелые значения недопустимы.
 */
export function formatMinutes(totalMinutes: number): string {
  if (!Number.isInteger(totalMinutes) || totalMinutes < 0) {
    throw new RangeError(`Minutes must be a non-negative integer, got ${totalMinutes}`);
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} мин`;
  }
  if (minutes === 0) {
    return `${hours} ч`;
  }
  return `${hours} ч ${minutes} мин`;
}
