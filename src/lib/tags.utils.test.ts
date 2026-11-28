import {
  NO_TAG_NAME,
  canCreateTagFromQuery,
  filterTagSuggestions,
  normalizeTagName,
} from './tags.utils';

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

describe('NO_TAG_NAME', () => {
  it('is the default untagged label', () => {
    expect(NO_TAG_NAME).toBe('no tag');
  });
});

describe('filterTagSuggestions', () => {
  const tags = [
    { id: '1', name: 'work' },
    { id: '2', name: 'deep focus' },
    { id: '3', name: 'meeting' },
  ];

  it('excludes selected tags and filters by query', () => {
    expect(filterTagSuggestions(tags, 'me', ['1']).map((tag) => tag.id)).toEqual(['3']);
  });

  it('returns unselected tags when query is empty', () => {
    expect(filterTagSuggestions(tags, '', ['2']).map((tag) => tag.id)).toEqual(['1', '3']);
  });
});

describe('canCreateTagFromQuery', () => {
  it('allows creating a new normalized name', () => {
    expect(canCreateTagFromQuery('  New Tag ', [{ name: 'work' }])).toBe(true);
  });

  it('rejects empty or duplicate names', () => {
    expect(canCreateTagFromQuery('   ', [{ name: 'work' }])).toBe(false);
    expect(canCreateTagFromQuery('Work', [{ name: 'work' }])).toBe(false);
  });
});
