import {
	applySelectionRange,
	getSelectionActionState,
	toggleGroupSelection,
	toggleSelection,
} from './ticketSelection.utils';

describe('toggleSelection', () => {
	it('adds and removes ids without mutating the source set', () => {
		const source = new Set(['a']);
		const added = toggleSelection(source, 'b');
		expect([...added].sort()).toEqual(['a', 'b']);
		expect([...source]).toEqual(['a']);

		const removed = toggleSelection(added, 'a');
		expect([...removed]).toEqual(['b']);
	});
});

describe('toggleGroupSelection', () => {
	it('selects the whole group when it is not fully selected', () => {
		expect([...toggleGroupSelection(new Set(['a']), ['b', 'c'])]).toEqual(['a', 'b', 'c']);
		expect([...toggleGroupSelection(new Set(['a']), ['a', 'b'])]).toEqual(['a', 'b']);
	});

	it('deselects the whole group when it is fully selected', () => {
		expect([...toggleGroupSelection(new Set(['a', 'b', 'c']), ['a', 'b'])]).toEqual(['c']);
	});

	it('returns a copy for an empty group', () => {
		const source = new Set(['a']);
		const result = toggleGroupSelection(source, []);
		expect([...result]).toEqual(['a']);
		expect(result).not.toBe(source);
	});
});

describe('applySelectionRange', () => {
	const ids = ['a', 'b', 'c', 'd'];

	it('selects an inclusive range of ids', () => {
		expect([...applySelectionRange(new Set(['a']), ids, 1, 3, true)]).toEqual(['a', 'b', 'c', 'd']);
	});

	it('deselects an inclusive range of ids', () => {
		expect([...applySelectionRange(new Set(ids), ids, 1, 2, false)]).toEqual(['a', 'd']);
	});

	it('handles reversed and out-of-bounds indexes', () => {
		expect([...applySelectionRange(new Set(), ids, 3, 1, true)]).toEqual(['b', 'c', 'd']);
		expect([...applySelectionRange(new Set(), ids, -2, 1, true)]).toEqual(['a', 'b']);
		expect([...applySelectionRange(new Set(ids), ids, 2, 99, false)]).toEqual(['a', 'b']);
	});

	it('returns a copy for an empty list', () => {
		const source = new Set(['a']);
		const result = applySelectionRange(source, [], 0, 1, false);
		expect([...result]).toEqual(['a']);
		expect(result).not.toBe(source);
	});
});

describe('getSelectionActionState', () => {
	it('disables everything for an empty selection', () => {
		expect(
			getSelectionActionState({ selectedCount: 0, runningSelectedCount: 0, archivedView: false }),
		).toEqual({
			canDelete: false,
			canArchive: false,
			canRestore: false,
			canStart: false,
			canStop: false,
		});
	});

	it('enables all actions for a mixed selection', () => {
		expect(
			getSelectionActionState({ selectedCount: 3, runningSelectedCount: 1, archivedView: false }),
		).toEqual({
			canDelete: true,
			canArchive: true,
			canRestore: false,
			canStart: true,
			canStop: true,
		});
	});

	it('disables start when all selected tickets are running', () => {
		const state = getSelectionActionState({
			selectedCount: 2,
			runningSelectedCount: 2,
			archivedView: false,
		});
		expect(state.canStart).toBe(false);
		expect(state.canStop).toBe(true);
	});

	it('disables stop when no selected tickets are running', () => {
		const state = getSelectionActionState({
			selectedCount: 2,
			runningSelectedCount: 0,
			archivedView: false,
		});
		expect(state.canStart).toBe(true);
		expect(state.canStop).toBe(false);
	});

	it('allows only restore and delete in the archive view', () => {
		expect(
			getSelectionActionState({ selectedCount: 2, runningSelectedCount: 0, archivedView: true }),
		).toEqual({
			canDelete: true,
			canArchive: false,
			canRestore: true,
			canStart: false,
			canStop: false,
		});
	});
});
