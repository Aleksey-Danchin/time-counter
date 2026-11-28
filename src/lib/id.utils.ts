import { createId } from '@paralleldrive/cuid2';

/**
 * Генерирует ID записи (cuid2). cuid2 не сортируется по времени,
 * поэтому порядок списков задается по `createdAt`.
 */
export function newId(): string {
  return createId();
}
