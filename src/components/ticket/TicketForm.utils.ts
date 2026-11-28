import type { IntervalEditorValue } from '$components/ticket/IntervalEditorModal';
import type { IntervalRow } from '$db/intervals';
import { formatTimePart } from '$lib/dates.utils';
import type { IntervalDraft } from '$lib/intervals.utils';
import { formatMinutes } from '$lib/minutes.utils';
import { formatTimerStartClock } from '$lib/timer.utils';

export type IntervalListItem = IntervalRow | (IntervalDraft & { id?: string });

/** Краткая подпись отрезка для списка в форме тикета. */
export function formatIntervalSummary(interval: IntervalListItem): string {
  const start = interval.start ?? null;
  const finish = interval.finish ?? null;
  const minutes = interval.accountingMinutes ?? 0;
  const date = interval.accountingDate ?? '';

  if (start != null && finish == null) {
    return `Идёт с ${formatTimerStartClock(start)}`;
  }
  if (start != null && finish != null) {
    return `${formatTimePart(start)} → ${formatTimePart(finish)} · ${formatMinutes(minutes)}`;
  }
  return `${date} · ${formatMinutes(minutes)}`;
}

/** IntervalRow → значение для IntervalEditorModal. */
export function intervalToEditorValue(interval: IntervalRow): IntervalEditorValue {
  const mode = interval.start != null && interval.finish != null ? 'interval' : 'date';
  return {
    id: interval.id,
    mode,
    start: interval.start,
    finish: interval.finish,
    accountingMinutes: interval.accountingMinutes,
    accountingDate: interval.accountingDate,
  };
}
