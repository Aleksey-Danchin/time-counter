/**
 * Нормализация названия тега: trim, схлопывание внутренних пробелов, нижний регистр.
 * Пустая строка после нормализации недопустима как имя тега.
 */
export function normalizeTagName(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toLowerCase();
}
