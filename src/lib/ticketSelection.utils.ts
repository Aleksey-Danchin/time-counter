export type SelectionActionState = {
	canDelete: boolean;
	canArchive: boolean;
	canRestore: boolean;
	canStart: boolean;
	canStop: boolean;
};

/** Переключает выбор одного тикета, не мутируя исходный Set. */
export function toggleSelection(selected: ReadonlySet<string>, id: string): Set<string> {
	const next = new Set(selected);
	if (next.has(id)) {
		next.delete(id);
	} else {
		next.add(id);
	}
	return next;
}

/**
 * Переключает выбор группы (например, всех тикетов дня): если выбраны все —
 * снимает, иначе добавляет все. Пустая группа возвращает копию выбора.
 */
export function toggleGroupSelection(
	selection: ReadonlySet<string>,
	groupIds: readonly string[],
): Set<string> {
	const next = new Set(selection);
	const allSelected = groupIds.length > 0 && groupIds.every((id) => next.has(id));
	for (const id of groupIds) {
		if (allSelected) {
			next.delete(id);
		} else {
			next.add(id);
		}
	}
	return next;
}

/**
 * Протяжка по чекбоксам: выставляет `select` для всех тикетов из диапазона
 * [fromIndex, toIndex] включительно; индексы обрезаются по границам списка.
 */
export function applySelectionRange(
	selection: ReadonlySet<string>,
	orderedIds: readonly string[],
	fromIndex: number,
	toIndex: number,
	select: boolean,
): Set<string> {
	const next = new Set(selection);
	if (orderedIds.length === 0) {
		return next;
	}
	const start = Math.max(0, Math.min(fromIndex, toIndex));
	const end = Math.min(orderedIds.length - 1, Math.max(fromIndex, toIndex));
	for (let index = start; index <= end; index += 1) {
		const id = orderedIds[index]!;
		if (select) {
			next.add(id);
		} else {
			next.delete(id);
		}
	}
	return next;
}

/**
 * Доступность массовых действий:
 * - обычный вид: удалить/архивировать при непустом выборе, запустить — если есть не запущенные,
 *   остановить — если есть запущенные;
 * - вид архива: только вернуть и удалить.
 */
export function getSelectionActionState(args: {
	selectedCount: number;
	runningSelectedCount: number;
	archivedView: boolean;
}): SelectionActionState {
	const hasSelection = args.selectedCount > 0;
	const hasRunning = args.runningSelectedCount > 0;
	const hasNotRunning = args.runningSelectedCount < args.selectedCount;

	if (args.archivedView) {
		return {
			canDelete: hasSelection,
			canArchive: false,
			canRestore: hasSelection,
			canStart: false,
			canStop: false,
		};
	}

	return {
		canDelete: hasSelection,
		canArchive: hasSelection,
		canRestore: false,
		canStart: hasSelection && hasNotRunning,
		canStop: hasRunning,
	};
}
