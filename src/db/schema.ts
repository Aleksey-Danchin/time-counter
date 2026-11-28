import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Схема v1. Все таймстемпы - UTC в миллисекундах (integer).
 * `accountingDate` - локальная дата учета в формате YYYY-MM-DD, фиксируется при создании.
 * `accountingMinutes` - целое число минут, обязательно.
 */
export const tickets = sqliteTable(
  'tickets',
  {
    id: text('id').primaryKey(),
    title: text('title'),
    description: text('description'),
    accountingMinutes: integer('accounting_minutes').notNull(),
    accountingDate: text('accounting_date').notNull(),
    start: integer('start'),
    finish: integer('finish'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (table) => [
    index('tickets_accounting_date_idx').on(table.accountingDate),
    index('tickets_deleted_at_idx').on(table.deletedAt),
  ],
);

/** Плоские теги. `name` хранится нормализованным (регистр, пробелы). Удаление тега = архивация. */
export const tags = sqliteTable('tags', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  archivedAt: integer('archived_at'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

/** Связь тикет - теги. Удаление тикета или тега каскадно чистит связки. */
export const ticketTags = sqliteTable(
  'ticket_tags',
  {
    ticketId: text('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.ticketId, table.tagId] })],
);

/**
 * Состояние активного таймера. Одна строка с фиксированным id = 1.
 * Время считается от `startedAt`, а не от таймера в памяти.
 * `ticketId` — черновик тикета, созданный при старте (см. DECISIONS п. 45).
 */
export const activeTimer = sqliteTable('active_timer', {
  id: integer('id').primaryKey(),
  startedAt: integer('started_at').notNull(),
  ticketId: text('ticket_id')
    .notNull()
    .references(() => tickets.id, { onDelete: 'cascade' }),
});
