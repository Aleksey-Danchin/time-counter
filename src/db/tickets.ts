import { and, desc, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';

import { accountingDateFromStart, nowUtcMs } from '$lib/dates.utils';
import { newId } from '$lib/id.utils';
import {
  resolveAccountingDate,
  type TicketDraft,
  validateTicketDraft,
} from '$lib/tickets.utils';
import { db } from './client';
import { ensureTagIds } from './tags';
import { tags, ticketTags, tickets } from './schema';

/** Черновик таймера: start задан, finish ещё нет — не показываем в списке и отчётах. */
const notTimerDraft = or(isNull(tickets.start), isNotNull(tickets.finish));

export type TicketRow = typeof tickets.$inferSelect;
export type TagSummary = { id: string; name: string };

export type TicketWithTags = TicketRow & {
  tags: TagSummary[];
};

export type PersistableTicketDraft = TicketDraft & {
  accountingMinutes: number;
};

function assertValidDraft(draft: TicketDraft): asserts draft is PersistableTicketDraft {
  const errors = validateTicketDraft(draft);
  if (errors.length > 0) {
    throw new Error(`Invalid ticket draft: ${errors.join(', ')}`);
  }
}

function toPersistedFields(draft: PersistableTicketDraft) {
  const accountingDate = resolveAccountingDate(draft);
  const title = draft.title?.trim() ? draft.title.trim() : null;
  const description = draft.description?.trim() ? draft.description.trim() : null;

  if (draft.mode === 'interval') {
    return {
      title,
      description,
      accountingMinutes: draft.accountingMinutes,
      accountingDate,
      start: draft.start ?? null,
      finish: draft.finish ?? null,
    };
  }

  return {
    title,
    description,
    accountingMinutes: draft.accountingMinutes,
    accountingDate,
    start: null,
    finish: null,
  };
}

export function loadTagsForTicketIds(ticketIds: string[]): Map<string, TagSummary[]> {
  const result = new Map<string, TagSummary[]>();
  if (ticketIds.length === 0) {
    return result;
  }

  const rows = db
    .select({
      ticketId: ticketTags.ticketId,
      id: tags.id,
      name: tags.name,
    })
    .from(ticketTags)
    .innerJoin(tags, eq(ticketTags.tagId, tags.id))
    .where(inArray(ticketTags.ticketId, ticketIds))
    .orderBy(tags.name)
    .all();

  for (const row of rows) {
    const list = result.get(row.ticketId) ?? [];
    list.push({ id: row.id, name: row.name });
    result.set(row.ticketId, list);
  }

  return result;
}

export function listTicketsWithTags(): TicketWithTags[] {
  const rows = db
    .select()
    .from(tickets)
    .where(and(isNull(tickets.deletedAt), notTimerDraft))
    .orderBy(desc(tickets.accountingDate), desc(tickets.createdAt))
    .all();

  const tagsByTicket = loadTagsForTicketIds(rows.map((row) => row.id));
  return rows.map((row) => ({
    ...row,
    tags: tagsByTicket.get(row.id) ?? [],
  }));
}

export type DraftTicketUpdate = {
  title?: string | null;
  description?: string | null;
  tagIds?: string[];
};

/**
 * Черновик при старте таймера: минуты = 0, finish = null, тег `no tag` по умолчанию.
 * Полная валидация учтённого времени не применяется.
 */
export function createDraftTicket(start: number): TicketWithTags {
  const tagIds = ensureTagIds([]);
  const now = nowUtcMs();
  const id = newId();
  const accountingDate = accountingDateFromStart(start);

  db.transaction((tx) => {
    tx.insert(tickets)
      .values({
        id,
        title: null,
        description: null,
        accountingMinutes: 0,
        accountingDate,
        start,
        finish: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      })
      .run();

    tx.insert(ticketTags)
      .values(tagIds.map((tagId) => ({ ticketId: id, tagId })))
      .run();
  });

  const created = getTicket(id);
  if (!created) {
    throw new Error('Failed to read created draft ticket');
  }
  return created;
}

/** Обновление полей черновика таймера (без финиша и учтённых минут). */
export function updateDraftTicket(id: string, update: DraftTicketUpdate): TicketWithTags {
  const existing = getTicket(id);
  if (!existing) {
    throw new Error(`Ticket not found: ${id}`);
  }
  if (existing.start == null || existing.finish != null) {
    throw new Error(`Ticket is not a timer draft: ${id}`);
  }

  const title =
    update.title !== undefined
      ? update.title?.trim()
        ? update.title.trim()
        : null
      : existing.title;
  const description =
    update.description !== undefined
      ? update.description?.trim()
        ? update.description.trim()
        : null
      : existing.description;
  const tagIds = update.tagIds !== undefined ? ensureTagIds(update.tagIds) : null;
  const now = nowUtcMs();

  db.transaction((tx) => {
    tx.update(tickets)
      .set({
        title,
        description,
        updatedAt: now,
      })
      .where(eq(tickets.id, id))
      .run();

    if (tagIds != null) {
      tx.delete(ticketTags).where(eq(ticketTags.ticketId, id)).run();
      tx.insert(ticketTags)
        .values(tagIds.map((tagId) => ({ ticketId: id, tagId })))
        .run();
    }
  });

  const updated = getTicket(id);
  if (!updated) {
    throw new Error('Failed to read updated draft ticket');
  }
  return updated;
}

export function getTicket(id: string): TicketWithTags | null {
  const row = db
    .select()
    .from(tickets)
    .where(and(eq(tickets.id, id), isNull(tickets.deletedAt)))
    .get();

  if (!row) {
    return null;
  }

  const tagsByTicket = loadTagsForTicketIds([row.id]);
  return {
    ...row,
    tags: tagsByTicket.get(row.id) ?? [],
  };
}

export function createTicket(draft: TicketDraft): TicketWithTags {
  const tagIds = ensureTagIds(draft.tagIds);
  const normalizedDraft = { ...draft, tagIds };
  assertValidDraft(normalizedDraft);
  const fields = toPersistedFields(normalizedDraft);
  const now = nowUtcMs();
  const id = newId();

  db.transaction((tx) => {
    tx.insert(tickets)
      .values({
        id,
        ...fields,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      })
      .run();

    tx.insert(ticketTags)
      .values(tagIds.map((tagId) => ({ ticketId: id, tagId })))
      .run();
  });

  const created = getTicket(id);
  if (!created) {
    throw new Error('Failed to read created ticket');
  }
  return created;
}

export function updateTicket(id: string, draft: TicketDraft): TicketWithTags {
  const tagIds = ensureTagIds(draft.tagIds);
  const normalizedDraft = { ...draft, tagIds };
  assertValidDraft(normalizedDraft);
  const existing = getTicket(id);
  if (!existing) {
    throw new Error(`Ticket not found: ${id}`);
  }

  const fields = toPersistedFields(normalizedDraft);
  const now = nowUtcMs();

  db.transaction((tx) => {
    tx.update(tickets)
      .set({
        ...fields,
        updatedAt: now,
      })
      .where(eq(tickets.id, id))
      .run();

    tx.delete(ticketTags).where(eq(ticketTags.ticketId, id)).run();

    tx.insert(ticketTags)
      .values(tagIds.map((tagId) => ({ ticketId: id, tagId })))
      .run();
  });

  const updated = getTicket(id);
  if (!updated) {
    throw new Error('Failed to read updated ticket');
  }
  return updated;
}

export function softDeleteTicket(id: string): void {
  const now = nowUtcMs();
  db.update(tickets)
    .set({
      deletedAt: now,
      updatedAt: now,
    })
    .where(and(eq(tickets.id, id), isNull(tickets.deletedAt)))
    .run();
}

/** Запрос для useLiveQuery: неудаленные тикеты без черновика таймера. */
export function ticketsLiveSelect() {
  return db
    .select()
    .from(tickets)
    .where(and(isNull(tickets.deletedAt), notTimerDraft))
    .orderBy(desc(tickets.accountingDate), desc(tickets.createdAt));
}
