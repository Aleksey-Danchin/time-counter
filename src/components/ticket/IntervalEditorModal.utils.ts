import type { IntervalValidationError } from '$lib/intervals.utils';
import { formatMinutes } from '$lib/minutes.utils';
import { physicalMinutes } from '$lib/tickets.utils';

export const INTERVAL_EDITOR_ERROR_LABELS: Record<IntervalValidationError, string> = {
  accounting_minutes_required: 'Укажите эффективное время больше нуля (например 1:30 или 90 мин)',
  finish_after_start: 'Финиш должен быть позже старта',
  interval_fields_required: 'Укажите старт и финиш',
  accounting_date_required: 'Укажите дату учета',
  accounting_date_invalid: 'Дата учета должна быть в формате ГГГГ-ММ-ДД',
};

/**
 * Если поле минут пустое — подставить физический интервал.
 * `setMinutesText` передаёт UI-сеттер.
 */
export function fillMinutesIfEmpty(
  currentText: string,
  startMs: number,
  finishMs: number,
  setMinutesText: (value: string) => void,
): void {
  if (currentText.trim().length > 0) {
    return;
  }
  const nextPhysical = physicalMinutes(startMs, finishMs);
  if (nextPhysical != null) {
    setMinutesText(formatMinutes(nextPhysical));
  }
}
