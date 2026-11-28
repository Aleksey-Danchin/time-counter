import { asc, eq, isNull } from 'drizzle-orm';

import { newId } from '../lib/id';
import { nowUtcMs } from '../lib/dates';
import { normalizeTagName } from '../lib/tags';
import { db } from './client';
import { tags } from './schema';

export type TagRow = typeof tags.$inferSelect;

export function listActiveTags(): TagRow[] {
  return db
    .select()
    .from(tags)
    .where(isNull(tags.archivedAt))
    .orderBy(asc(tags.name))
    .all();
}

/**
 * Находит тег по нормализованному имени или создает новый.
 * Уникальность обеспечена индексом `name`.
 */
export function findOrCreateTag(rawName: string): TagRow {
  const name = normalizeTagName(rawName);
  if (name.length === 0) {
    throw new Error('Tag name must not be empty');
  }

  const existing = db.select().from(tags).where(eq(tags.name, name)).get();
  if (existing) {
    return existing;
  }

  const now = nowUtcMs();
  const row: TagRow = {
    id: newId(),
    name,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(tags).values(row).run();
  return row;
}
