import type { IntervalEditorValue } from '$components/ticket/IntervalEditorModal';
import type { IntervalRow } from '$db/intervals';
import { formatTimePart } from '$lib/dates.utils';
import type { IntervalDraft } from '$lib/intervals.utils';
import { formatMinutes } from '$lib/minutes.utils';
import { physicalMinutes } from '$lib/tickets.utils';
import { formatTimerStartClock } from '$lib/timer.utils';

export type IntervalListItem = IntervalRow | (IntervalDraft & { id?: string });

/** Краткая подпись отрезка: границы/дата и длительность (не эффективное время тикета). */
export function formatIntervalSummary(interval: IntervalListItem): string {
  const start = interval.start ?? null;
  const finish = interval.finish ?? null;
  const date = interval.accountingDate ?? '';

  if (start != null && finish == null) {
    return `Идёт с ${formatTimerStartClock(start)}`;
  }
  if (start != null && finish != null) {
    const duration = physicalMinutes(start, finish) ?? interval.accountingMinutes ?? 0;
    return `${formatTimePart(start)} → ${formatTimePart(finish)} · ${formatMinutes(duration)}`;
  }
  const duration = interval.accountingMinutes ?? 0;
  return `${date} · ${formatMinutes(duration)}`;
}

/** IntervalRow → значение для IntervalEditorModal. */
export function intervalToEditorValue(interval: IntervalRow): IntervalEditorValue {
  const mode = interval.start != null && interval.finish != null ? 'interval' : 'date';
  return {
    id: interval.id,
    mode,
    start: interval.start,
    finish: interval.finish,
    accountingMinutes: mode === 'date' ? interval.accountingMinutes : null,
    accountingDate: interval.accountingDate,
  };
}
