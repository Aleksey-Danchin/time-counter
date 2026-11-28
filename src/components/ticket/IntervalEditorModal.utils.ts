import type { IntervalValidationError } from '$lib/intervals.utils';

export const INTERVAL_EDITOR_ERROR_LABELS: Record<IntervalValidationError, string> = {
  duration_required: 'Укажите длительность (например 1:30 или 90 мин)',
  duration_invalid: 'Длительность должна быть целым числом минут ≥ 0',
  finish_after_start: 'Финиш должен быть позже старта',
  interval_fields_required: 'Укажите старт и финиш',
  accounting_date_required: 'Укажите дату учета',
  accounting_date_invalid: 'Дата учета должна быть в формате ГГГГ-ММ-ДД',
};
