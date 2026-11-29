import {
	NO_TAG_NAME,
	canCreateTagFromQuery,
	checkTagRename,
	filterTagSuggestions,
	isProtectedTagName,
	normalizeTagName,
	ticketIdsNeedingTargetLink,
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

describe('isProtectedTagName', () => {
	it('protects the system no tag label regardless of case and spaces', () => {
		expect(isProtectedTagName('No  Tag')).toBe(true);
		expect(isProtectedTagName('work')).toBe(false);
	});
});

describe('checkTagRename', () => {
	const tag = { id: 'a', name: 'work' };
	const all = [tag, { id: 'b', name: 'deep focus' }, { id: 'c', name: 'no tag' }];

	it('returns ok with normalized name', () => {
		expect(checkTagRename('  Client  X ', tag, all)).toEqual({ kind: 'ok', name: 'client x' });
	});

	it('returns unchanged when normalized name is the same', () => {
		expect(checkTagRename(' WORK ', tag, all)).toEqual({ kind: 'unchanged' });
	});

	it('returns empty for blank input', () => {
		expect(checkTagRename('   ', tag, all)).toEqual({ kind: 'empty' });
	});

	it('returns conflict with target id when name is taken by another tag', () => {
		expect(checkTagRename('Deep  Focus', tag, all)).toEqual({
			kind: 'conflict',
			targetId: 'b',
			targetName: 'deep focus',
		});
	});

	it('blocks renaming the system no tag tag', () => {
		expect(checkTagRename('other', { id: 'c', name: 'no tag' }, all)).toEqual({
			kind: 'protected',
		});
	});
});

describe('ticketIdsNeedingTargetLink', () => {
	it('returns source tickets that do not yet have the target tag', () => {
		expect(ticketIdsNeedingTargetLink(['t1', 't2', 't3'], ['t2'])).toEqual(['t1', 't3']);
	});

	it('dedupes source ids and returns empty when all are linked', () => {
		expect(ticketIdsNeedingTargetLink(['t1', 't1'], ['t1'])).toEqual([]);
		expect(ticketIdsNeedingTargetLink(['t1', 't1'], [])).toEqual(['t1']);
	});
});
