import { accountingDateFromStart } from './dates';

export type TicketMode = 'interval' | 'date';

export type TicketDraft = {
  mode: TicketMode;
  title?: string | null;
  description?: string | null;
  accountingMinutes: number | null;
  accountingDate?: string | null;
  start?: number | null;
  finish?: number | null;
  tagIds: string[];
};

export type TicketValidationError =
  | 'accounting_minutes_required'
  | 'tags_required'
  | 'finish_after_start'
  | 'interval_fields_required'
  | 'accounting_date_required'
  | 'accounting_date_invalid';

export type TicketForGrouping = {
  id: string;
  accountingDate: string;
  accountingMinutes: number;
};

export type DaySection<T extends TicketForGrouping> = {
  date: string;
  totalMinutes: number;
  data: T[];
};

const ACCOUNTING_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Физическое время интервала в целых минутах (округление вниз).
 * Для режима «дата» (нет старта/финиша) возвращает `null`.
 */
export function physicalMinutes(start: number | null | undefined, finish: number | null | undefined): number | null {
  if (start == null || finish == null) {
    return null;
  }
  if (finish <= start) {
    return null;
  }
  return Math.floor((finish - start) / 60_000);
}

/** Мягкое предупреждение: учтенное больше физического. Не блокирует сохранение. */
export function isAccountedAbovePhysical(accounted: number, physical: number | null): boolean {
  if (physical == null) {
    return false;
  }
  return accounted > physical;
}

export function validateTicketDraft(draft: TicketDraft): TicketValidationError[] {
  const errors: TicketValidationError[] = [];

  if (draft.accountingMinutes == null || draft.accountingMinutes <= 0) {
    errors.push('accounting_minutes_required');
  }

  if (draft.tagIds.length === 0) {
    errors.push('tags_required');
  }

  if (draft.mode === 'interval') {
    if (draft.start == null || draft.finish == null) {
      errors.push('interval_fields_required');
    } else if (draft.finish <= draft.start) {
      errors.push('finish_after_start');
    }
  } else {
    const date = draft.accountingDate?.trim() ?? '';
    if (date.length === 0) {
      errors.push('accounting_date_required');
    } else if (!ACCOUNTING_DATE_RE.test(date)) {
      errors.push('accounting_date_invalid');
    }
  }

  return errors;
}

/**
 * Дата учета для сохранения: из старта в режиме «интервал»,
 * иначе вручную введенная `accountingDate`.
 */
export function resolveAccountingDate(draft: TicketDraft): string {
  if (draft.mode === 'interval') {
    if (draft.start == null) {
      throw new Error('start is required for interval mode');
    }
    return accountingDateFromStart(draft.start);
  }
  const date = draft.accountingDate?.trim();
  if (!date) {
    throw new Error('accountingDate is required for date mode');
  }
  return date;
}

/**
 * Группировка тикетов по дате учета (убывание дат).
 * Итог дня = сумма `accountingMinutes`. Порядок внутри дня сохраняется.
 */
export function groupTicketsByDay<T extends TicketForGrouping>(tickets: T[]): DaySection<T>[] {
  const byDate = new Map<string, T[]>();

  for (const ticket of tickets) {
    const existing = byDate.get(ticket.accountingDate);
    if (existing) {
      existing.push(ticket);
    } else {
      byDate.set(ticket.accountingDate, [ticket]);
    }
  }

  const dates = [...byDate.keys()].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  return dates.map((date) => {
    const data = byDate.get(date) ?? [];
    const totalMinutes = data.reduce((sum, ticket) => sum + ticket.accountingMinutes, 0);
    return { date, totalMinutes, data };
  });
}
