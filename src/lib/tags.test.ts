import { normalizeTagName } from './tags';

describe('normalizeTagName', () => {
  it('trims and lowercases', () => {
    expect(normalizeTagName('  Work  ')).toBe('work');
  });

  it('collapses internal whitespace', () => {
    expect(normalizeTagName('Deep   Focus')).toBe('deep focus');
  });

  it('returns empty string for blank input', () => {
    expect(normalizeTagName('   ')).toBe('');
    expect(normalizeTagName('')).toBe('');
  });

  it('keeps single spaces between words', () => {
    expect(normalizeTagName('Alpha Beta')).toBe('alpha beta');
  });
});
