import { accountingDateFromStart } from './dates.utils';
import { physicalMinutes } from './tickets.utils';

export type IntervalLike = {
  start: number | null;
  finish: number | null;
  /** Длительность отрезка (для date-режима; для sf обычно = physical). Не «эффективное время». */
  accountingMinutes: number;
  accountingDate: string;
};

/** Сумма длительностей отрезков (поле duration в БД). */
export function sumIntervalMinutes(intervals: { accountingMinutes: number }[]): number {
  return intervals.reduce((sum, interval) => sum + interval.accountingMinutes, 0);
}

/**
 * Сумма длительностей для join-кнопки эффективного времени тикета:
 * sf (есть start и finish) → physicalMinutes; d (оба null) → duration (accountingMinutes);
 * открытый sf (finish null) → 0.
 */
export function sumIntervalDurations(
  intervals: {
    start: number | null;
    finish: number | null;
    accountingMinutes: number;
  }[],
): number {
  return intervals.reduce((sum, interval) => {
    if (interval.start != null && interval.finish != null) {
      return sum + (physicalMinutes(interval.start, interval.finish) ?? 0);
    }
    if (interval.start == null && interval.finish == null) {
      return sum + interval.accountingMinutes;
    }
    return sum;
  }, 0);
}

/**
 * Денормализованная дата учета тикета:
 * - дата последнего закрытого отрезка;
 * - если закрытых нет — accountingDate открытого;
 * - если отрезков нет — null.
 */
export function resolveTicketAccountingDate(intervals: IntervalLike[]): string | null {
  if (intervals.length === 0) {
    return null;
  }

  const closed = intervals.filter((interval) => interval.finish != null || interval.start == null);
  const pool = closed.length > 0 ? closed : intervals;

  const sorted = [...pool].sort((a, b) => {
    const aKey = a.finish ?? a.start ?? a.accountingDate;
    const bKey = b.finish ?? b.start ?? b.accountingDate;
    if (aKey < bKey) {
      return -1;
    }
    if (aKey > bKey) {
      return 1;
    }
    return 0;
  });

  return sorted[sorted.length - 1]!.accountingDate;
}

export function accountingDateForInterval(
  start: number | null | undefined,
  fallbackDate: string,
): string {
  if (start != null) {
    return accountingDateFromStart(start);
  }
  return fallbackDate;
}

export type IntervalDraft = {
  mode: 'interval' | 'date';
  start?: number | null;
  finish?: number | null;
  /** Длительность (только для date). Для sf вычисляется из start/finish при сохранении. */
  accountingMinutes: number | null;
  accountingDate?: string | null;
};

export type IntervalValidationError =
  | 'duration_required'
  | 'duration_invalid'
  | 'finish_after_start'
  | 'interval_fields_required'
  | 'accounting_date_required'
  | 'accounting_date_invalid';

const ACCOUNTING_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateIntervalDraft(draft: IntervalDraft): IntervalValidationError[] {
  const errors: IntervalValidationError[] = [];

  if (draft.mode === 'interval') {
    if (draft.start == null || draft.finish == null) {
      errors.push('interval_fields_required');
    } else if (draft.finish <= draft.start) {
      errors.push('finish_after_start');
    }
    return errors;
  }

  const date = draft.accountingDate?.trim() ?? '';
  if (date.length === 0) {
    errors.push('accounting_date_required');
  } else if (!ACCOUNTING_DATE_RE.test(date)) {
    errors.push('accounting_date_invalid');
  }

  if (draft.accountingMinutes == null) {
    errors.push('duration_required');
  } else if (!Number.isInteger(draft.accountingMinutes) || draft.accountingMinutes < 0) {
    errors.push('duration_invalid');
  }

  return errors;
}

/** Длительность для записи в БД: physical для sf, иначе draft.accountingMinutes. */
export function resolveIntervalDuration(draft: IntervalDraft): number {
  if (draft.mode === 'interval') {
    return physicalMinutes(draft.start, draft.finish) ?? 0;
  }
  return draft.accountingMinutes ?? 0;
}
