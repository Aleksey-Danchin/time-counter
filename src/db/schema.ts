import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex,
} from 'drizzle-orm/sqlite-core';

/**
 * Тикет — задача/дело. `accountingMinutes` и `accountingDate` денормализованы из отрезков.
 * Старт/финиш живут в `ticket_intervals`, не на тикете.
 */
export const tickets = sqliteTable(
	'tickets',
	{
		id: text('id').primaryKey(),
		title: text('title'),
		description: text('description'),
		accountingMinutes: integer('accounting_minutes').notNull(),
		accountingDate: text('accounting_date').notNull(),
		createdAt: integer('created_at').notNull(),
		updatedAt: integer('updated_at').notNull(),
		deletedAt: integer('deleted_at'),
		archivedAt: integer('archived_at'),
	},
	(table) => [
		index('tickets_accounting_date_idx').on(table.accountingDate),
		index('tickets_deleted_at_idx').on(table.deletedAt),
		index('tickets_archived_at_idx').on(table.archivedAt),
	],
);

/** Плоские теги. `name` хранится нормализованным (регистр, пробелы). Удаление тега = архивация. */
export const tags = sqliteTable('tags', {
	id: text('id').primaryKey(),
	name: text('name').notNull().unique(),
	color: text('color'),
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
 * Временной отрезок тикета. `finish = null` — открытый (идёт таймер).
 * Режим «дата»: `start` и `finish` оба null.
 */
export const ticketIntervals = sqliteTable(
	'ticket_intervals',
	{
		id: text('id').primaryKey(),
		ticketId: text('ticket_id')
			.notNull()
			.references(() => tickets.id, { onDelete: 'cascade' }),
		start: integer('start'),
		finish: integer('finish'),
		accountingMinutes: integer('accounting_minutes').notNull(),
		accountingDate: text('accounting_date').notNull(),
		createdAt: integer('created_at').notNull(),
		updatedAt: integer('updated_at').notNull(),
	},
	(table) => [index('ticket_intervals_ticket_id_idx').on(table.ticketId)],
);

/**
 * Активные таймеры: много строк, не больше одной на тикет (`ticketId` unique).
 * Время считается от `startedAt`. Связь с открытым отрезком через `intervalId`.
 */
export const activeTimer = sqliteTable(
	'active_timer',
	{
		id: text('id').primaryKey(),
		startedAt: integer('started_at').notNull(),
		ticketId: text('ticket_id')
			.notNull()
			.references(() => tickets.id, { onDelete: 'cascade' }),
		intervalId: text('interval_id')
			.notNull()
			.references(() => ticketIntervals.id, { onDelete: 'cascade' }),
	},
	(table) => [uniqueIndex('active_timer_ticket_id_uidx').on(table.ticketId)],
);
