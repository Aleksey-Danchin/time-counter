/**
 * Форматирует прошедшее время таймера от `startedAt` до `nowMs`.
 * `MM:SS` если меньше часа, иначе `H:MM:SS`. Отрицательный интервал → `00:00`.
 */
export function formatElapsed(startedAt: number, nowMs: number = Date.now()): string {
  const elapsedMs = Math.max(0, nowMs - startedAt);
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/** Локальное время старта для баннера: `HH:MM`. */
export function formatTimerStartClock(startedAt: number): string {
  const date = new Date(startedAt);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
