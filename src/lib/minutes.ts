/**
 * Парсинг времени учета. Принимает:
 * - `1:30` (часы:минуты, минуты от 00 до 59)
 * - `90 мин` (с пробелом или без, точка в конце допустима)
 * - `1 ч 30 мин` (формат, которым выводится итог)
 *
 * Возвращает целое число минут или `null`, если строка не распознана.
 */
export function parseMinutes(input: string): number | null {
  const value = input.trim().toLowerCase();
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

  const hm = /^(\d+)\s*ч(?:\s*(\d+)\s*мин\.?)?$/.exec(value);
  if (hm) {
    const hours = Number(hm[1]);
    const minutes = hm[2] === undefined ? 0 : Number(hm[2]);
    if (minutes > 59) {
      return null;
    }
    return hours * 60 + minutes;
  }

  const onlyMinutes = /^(\d+)\s*мин\.?$/.exec(value);
  if (onlyMinutes) {
    return Number(onlyMinutes[1]);
  }

  return null;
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
