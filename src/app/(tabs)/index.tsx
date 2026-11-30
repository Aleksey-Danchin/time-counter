import Ionicons from '@expo/vector-icons/Ionicons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, useFocusEffect, useNavigation, type Href } from 'expo-router';
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type ComponentRef,
	type ReactNode,
	type RefObject,
} from 'react';
import { Alert, BackHandler, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HeaderTimerSlot } from '$components/HeaderTimerSlot';
import { DayHeader } from '$components/ticket/DayHeader';
import { TicketListItem } from '$components/ticket/TicketListItem';
import { TicketSelectionActionsBar } from '$components/ticket/TicketSelectionControls';
import {
	activeTimerLiveSelect,
	getActiveTimerForTicket,
	startTimerOnTicket,
	stopTimer,
} from '$db/activeTimer';
import {
	archiveTickets,
	loadTagsForTicketIds,
	softDeleteTickets,
	ticketsLiveSelect,
	unarchiveTickets,
	type TicketWithTags,
} from '$db/tickets';
import {
	applySelectionRange,
	getSelectionActionState,
	toggleGroupSelection,
	toggleSelection,
} from '$lib/ticketSelection.utils';
import { groupTicketsByDay } from '$lib/tickets.utils';
import { useUiStore } from '$store/ui';

type TicketSection =
	| { kind: 'running'; key: string; data: TicketWithTags[] }
	| { kind: 'day'; key: string; date: string; totalMinutes: number; data: TicketWithTags[] };

type RowMeasurement = { top: number; bottom: number; ticketId: string };

type ViewInstance = ComponentRef<typeof View>;
type RowRef = { node: ViewInstance; ticketId: string };

type MeasuredRowProps = {
	rowKey: string;
	ticketId: string;
	rowRefs: RefObject<Map<string, RowRef>>;
	children: ReactNode;
};

/** Обёртка для замера координат строки при протяжке по чекбоксам. */
function MeasuredTicketRow({ rowKey, ticketId, rowRefs, children }: MeasuredRowProps) {
	const ref = useRef<ViewInstance>(null);

	useEffect(() => {
		const node = ref.current;
		if (!node) {
			return;
		}
		const rows = rowRefs.current;
		rows.set(rowKey, { node, ticketId });
		return () => {
			rows.delete(rowKey);
		};
	}, [rowKey, ticketId, rowRefs]);

	return (
		<View ref={ref} collapsable={false}>
			{children}
		</View>
	);
}

const NAV_DEBOUNCE_MS = 400;

export default function TicketsScreen() {
	const { data: ticketRows } = useLiveQuery(ticketsLiveSelect());
	const { data: timerRows } = useLiveQuery(activeTimerLiveSelect());
	const navigation = useNavigation();
	const lastNavAtRef = useRef(0);
	const rowRefs = useRef(new Map<string, RowRef>());
	const rowRects = useRef(new Map<string, RowMeasurement>());
	const dragStateRef = useRef<{
		intent: boolean;
		startKey: string;
		selection: Set<string>;
		lastIndex: number | null;
	} | null>(null);

	const [showArchived, setShowArchived] = useState(false);
	const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
	const setTicketSelectionActive = useUiStore((state) => state.setTicketSelectionActive);

	const navigateOnce = useCallback((href: Href) => {
		const now = Date.now();
		if (now - lastNavAtRef.current < NAV_DEBOUNCE_MS) {
			return;
		}
		lastNavAtRef.current = now;
		router.navigate(href);
	}, []);

	const timersByTicket = useMemo(() => {
		const map = new Map<string, number>();
		for (const row of timerRows ?? []) {
			map.set(row.ticketId, row.startedAt);
		}
		return map;
	}, [timerRows]);

	const ticketsWithTags = useMemo<TicketWithTags[]>(() => {
		const rows = ticketRows ?? [];
		const tagsByTicket = loadTagsForTicketIds(rows.map((row) => row.id));
		return rows.map((row) => ({
			...row,
			tags: tagsByTicket.get(row.id) ?? [],
		}));
	}, [ticketRows]);

	const visibleTickets = useMemo(
		() =>
			ticketsWithTags.filter((ticket) =>
				showArchived ? ticket.archivedAt != null : ticket.archivedAt == null,
			),
		[ticketsWithTags, showArchived],
	);

	const visibleIds = useMemo(() => visibleTickets.map((ticket) => ticket.id), [visibleTickets]);
	const visibleIdSet = useMemo(() => new Set(visibleIds), [visibleIds]);

	// Выбор хранится по id, но действует только на тикеты текущего вида.
	const selectedVisibleIds = useMemo(() => {
		if (selectedIds.size === 0) {
			return selectedIds;
		}
		return new Set([...selectedIds].filter((id) => visibleIdSet.has(id)));
	}, [selectedIds, visibleIdSet]);
	const isSelecting = selectedVisibleIds.size > 0;

	const sections = useMemo<TicketSection[]>(() => {
		const result: TicketSection[] = [];
		const runningTickets = visibleTickets.filter((ticket) => timersByTicket.has(ticket.id));
		if (runningTickets.length > 0) {
			result.push({ kind: 'running', key: 'running', data: runningTickets });
		}
		for (const day of groupTicketsByDay(visibleTickets)) {
			result.push({
				kind: 'day',
				key: day.date,
				date: day.date,
				totalMinutes: day.totalMinutes,
				data: day.data,
			});
		}
		return result;
	}, [visibleTickets, timersByTicket]);

	const selectedRunningCount = useMemo(() => {
		let count = 0;
		for (const id of selectedVisibleIds) {
			if (timersByTicket.has(id)) {
				count += 1;
			}
		}
		return count;
	}, [selectedVisibleIds, timersByTicket]);

	const actionState = useMemo(
		() =>
			getSelectionActionState({
				selectedCount: selectedVisibleIds.size,
				runningSelectedCount: selectedRunningCount,
				archivedView: showArchived,
			}),
		[selectedVisibleIds.size, selectedRunningCount, showArchived],
	);

	const exitSelection = useCallback(() => {
		setSelectedIds(new Set());
		dragStateRef.current = null;
		setTicketSelectionActive(false);
	}, [setTicketSelectionActive]);

	const enterSelection = (ticketId: string) => {
		setSelectedIds(new Set([ticketId]));
		setTicketSelectionActive(true);
	};

	const toggleTicket = (ticketId: string) => {
		const next = toggleSelection(selectedVisibleIds, ticketId);
		setSelectedIds(next);
		setTicketSelectionActive(next.size > 0);
	};

	const toggleDay = (dayIds: string[]) => {
		const next = toggleGroupSelection(selectedVisibleIds, dayIds);
		setSelectedIds(next);
		setTicketSelectionActive(next.size > 0);
	};

	const toggleArchivedView = useCallback(() => {
		exitSelection();
		setShowArchived((value) => !value);
	}, [exitSelection]);

	const measureRows = () => {
		rowRects.current.clear();
		for (const [key, { node, ticketId }] of rowRefs.current) {
			node.measureInWindow((_x, y, _width, height) => {
				rowRects.current.set(key, { top: y, bottom: y + height, ticketId });
			});
		}
	};

	const startCheckboxDrag = (rowKey: string, ticketId: string, wasSelected: boolean) => {
		const intent = !wasSelected;
		const selection = new Set(selectedVisibleIds);
		if (intent) {
			selection.add(ticketId);
		} else {
			selection.delete(ticketId);
		}
		dragStateRef.current = { intent, startKey: rowKey, selection, lastIndex: null };
		setSelectedIds(selection);
		setTicketSelectionActive(selection.size > 0);
		measureRows();
	};

	const moveCheckboxDrag = (pageY: number) => {
		const drag = dragStateRef.current;
		if (!drag) {
			return;
		}
		const measured = [...rowRects.current.entries()].sort((a, b) => a[1].top - b[1].top);
		const index = measured.findIndex(([, rect]) => pageY >= rect.top && pageY <= rect.bottom);
		if (index < 0) {
			return;
		}
		const orderedKeys = measured.map(([key]) => key);
		const orderedTicketIds = measured.map(([, rect]) => rect.ticketId);
		let fromIndex = drag.lastIndex;
		if (fromIndex == null) {
			const startIndex = orderedKeys.indexOf(drag.startKey);
			fromIndex = startIndex >= 0 ? startIndex : index;
		}
		if (fromIndex === index && drag.lastIndex != null) {
			return;
		}
		const next = applySelectionRange(
			drag.selection,
			orderedTicketIds,
			fromIndex,
			index,
			drag.intent,
		);
		drag.selection = next;
		drag.lastIndex = index;
		setSelectedIds(next);
		setTicketSelectionActive(next.size > 0);
	};

	const endCheckboxDrag = () => {
		dragStateRef.current = null;
		rowRects.current.clear();
	};

	// Иконка архива в шапке и счётчик выбранного вместо заголовка раздела.
	useLayoutEffect(() => {
		navigation.setOptions({
			headerTitle: isSelecting ? `Выбрано: ${selectedVisibleIds.size}` : 'Тикеты',
			headerRight: () => (
				<View style={styles.headerActions}>
					<Pressable
						onPress={toggleArchivedView}
						hitSlop={8}
						accessibilityRole="switch"
						accessibilityState={{ checked: showArchived }}
						accessibilityLabel={
							showArchived ? 'Показать активные тикеты' : 'Показать архивные тикеты'
						}
						style={({ pressed }) => [
							styles.archiveHeaderButton,
							pressed && styles.headerButtonPressed,
						]}
					>
						<Ionicons
							name={showArchived ? 'archive' : 'archive-outline'}
							size={22}
							color={showArchived ? '#2563eb' : '#111827'}
						/>
					</Pressable>
					<HeaderTimerSlot />
				</View>
			),
		});
	}, [navigation, isSelecting, selectedVisibleIds.size, showArchived, toggleArchivedView]);

	// Аппаратная «Назад» сначала выходит из режима выбора.
	useEffect(() => {
		if (!isSelecting) {
			return;
		}
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			exitSelection();
			return true;
		});
		return () => subscription.remove();
	}, [isSelecting, exitSelection]);

	// В режиме выбора нижние табы скрываются — панель действий занимает их место.
	useEffect(() => {
		setTicketSelectionActive(isSelecting);
	}, [isSelecting, setTicketSelectionActive]);

	useEffect(() => {
		return () => setTicketSelectionActive(false);
	}, [setTicketSelectionActive]);

	// При уходе с экрана режим выбора не сохраняется.
	useFocusEffect(
		useCallback(() => {
			return () => exitSelection();
		}, [exitSelection]),
	);

	const handleStart = (ticketId: string) => {
		try {
			startTimerOnTicket(ticketId);
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Не удалось запустить таймер';
			Alert.alert('Таймер', message);
		}
	};

	const handleStop = (ticketId: string) => {
		try {
			stopTimer(ticketId);
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Не удалось остановить таймер';
			Alert.alert('Таймер', message);
		}
	};

	const stopTimersForTickets = (ids: string[]): string[] => {
		const errors: string[] = [];
		for (const id of ids) {
			// Проверяем БД, а не снимок live query: таймер мог появиться/исчезнуть после рендера.
			if (!getActiveTimerForTicket(id)) {
				continue;
			}
			try {
				stopTimer(id);
			} catch (error) {
				errors.push(error instanceof Error ? error.message : 'Не удалось остановить таймер');
			}
		}
		return errors;
	};

	const startTimersForTickets = (ids: string[]): string[] => {
		const errors: string[] = [];
		for (const id of ids) {
			if (getActiveTimerForTicket(id)) {
				continue;
			}
			try {
				startTimerOnTicket(id);
			} catch (error) {
				errors.push(error instanceof Error ? error.message : 'Не удалось запустить таймер');
			}
		}
		return errors;
	};

	const reportBulkErrors = (errors: string[]) => {
		if (errors.length === 0) {
			return;
		}
		const suffix = errors.length > 1 ? `\nЕщё ошибок: ${errors.length - 1}` : '';
		Alert.alert('Таймеры', `${errors[0]}${suffix}`);
	};

	const handleBulkStart = () => {
		reportBulkErrors(startTimersForTickets([...selectedVisibleIds]));
	};

	const handleBulkStop = () => {
		reportBulkErrors(stopTimersForTickets([...selectedVisibleIds]));
	};

	const handleBulkArchive = () => {
		const ids = [...selectedVisibleIds];
		if (ids.length === 0) {
			return;
		}
		const hasRunning = ids.some((id) => timersByTicket.has(id));
		const runningNote = hasRunning ? '\nИдущие таймеры будут остановлены, время сохранится.' : '';

		Alert.alert(
			`Архивировать выбранные тикеты (${ids.length})?`,
			`Тикеты будут скрыты в архиве.${runningNote}`,
			[
				{ text: 'Отмена', style: 'cancel' },
				{
					text: 'Архивировать',
					onPress: () => {
						const stopErrors = stopTimersForTickets(ids);
						archiveTickets(ids);
						exitSelection();
						reportBulkErrors(stopErrors);
					},
				},
			],
		);
	};

	const handleBulkRestore = () => {
		unarchiveTickets([...selectedVisibleIds]);
		exitSelection();
	};

	const handleBulkDelete = () => {
		const ids = [...selectedVisibleIds];
		if (ids.length === 0) {
			return;
		}
		const hasRunning = ids.some((id) => timersByTicket.has(id));
		const runningNote = hasRunning ? '\nИдущие таймеры будут остановлены, время сохранится.' : '';

		Alert.alert(
			`Удалить выбранные тикеты (${ids.length})?`,
			`Тикеты будут скрыты из списка.${runningNote}`,
			[
				{ text: 'Отмена', style: 'cancel' },
				{
					text: 'Удалить',
					style: 'destructive',
					onPress: () => {
						const stopErrors = stopTimersForTickets(ids);
						softDeleteTickets(ids);
						exitSelection();
						reportBulkErrors(stopErrors);
					},
				},
			],
		);
	};

	return (
		<View style={styles.screen}>
			{sections.length === 0 ? (
				<View style={styles.empty}>
					<Text style={styles.emptyTitle}>
						{showArchived ? 'Архивных тикетов нет' : 'Тикетов пока нет'}
					</Text>
					<Text style={styles.emptySubtitle}>
						{showArchived
							? 'Нажмите иконку архива в шапке, чтобы вернуться к активным тикетам'
							: 'Нажмите «+ Новый тикет» или play в шапке'}
					</Text>
				</View>
			) : (
				<SectionList<TicketWithTags, TicketSection>
					sections={sections}
					keyExtractor={(item, index) => `${item.id}-${index}`}
					stickySectionHeadersEnabled
					renderSectionHeader={({ section }) => {
						if (section.kind === 'running') {
							return (
								<View style={styles.runningHeader}>
									<Text style={styles.runningHeaderText}>Активные таймеры</Text>
								</View>
							);
						}
						const dayIds = section.data.map((ticket) => ticket.id);
						const selectedInDay = dayIds.filter((id) => selectedVisibleIds.has(id)).length;
						return (
							<DayHeader
								date={section.date}
								totalMinutes={section.totalMinutes}
								selectable={isSelecting}
								selected={dayIds.length > 0 && selectedInDay === dayIds.length}
								partiallySelected={selectedInDay > 0 && selectedInDay < dayIds.length}
								onToggle={() => toggleDay(dayIds)}
							/>
						);
					}}
					renderSectionFooter={({ section }) =>
						section.kind === 'running' ? (
							<View style={styles.runningDividerWrap}>
								<View style={styles.runningDivider} />
							</View>
						) : null
					}
					renderItem={({ item, index, section }) => {
						const startedAt = timersByTicket.get(item.id);
						const isRunning = startedAt != null;
						const rowKey = `${section.key}-${item.id}-${index}`;
						return (
							<MeasuredTicketRow ticketId={item.id} rowKey={rowKey} rowRefs={rowRefs}>
								<TicketListItem
									title={item.title}
									tags={item.tags}
									accountingMinutes={item.accountingMinutes}
									isRunning={isRunning}
									runningStartedAt={startedAt ?? null}
									selectionMode={isSelecting}
									selected={selectedVisibleIds.has(item.id)}
									onPress={() =>
										isSelecting ? toggleTicket(item.id) : navigateOnce(`/ticket/${item.id}`)
									}
									onLongPress={() =>
										isSelecting ? toggleTicket(item.id) : enterSelection(item.id)
									}
									onCheckboxDragStart={(wasSelected) =>
										startCheckboxDrag(rowKey, item.id, wasSelected)
									}
									onCheckboxDragMove={moveCheckboxDrag}
									onCheckboxDragEnd={endCheckboxDrag}
									onStart={
										!isSelecting && !showArchived && !isRunning
											? () => handleStart(item.id)
											: undefined
									}
									onStop={
										!isSelecting && !showArchived && isRunning
											? () => handleStop(item.id)
											: undefined
									}
								/>
							</MeasuredTicketRow>
						);
					}}
					contentContainerStyle={styles.listContent}
				/>
			)}

			{isSelecting ? (
				<SafeAreaView edges={['bottom']} style={styles.selectionActionsSafe}>
					<TicketSelectionActionsBar
						archivedView={showArchived}
						state={actionState}
						onDelete={handleBulkDelete}
						onArchive={handleBulkArchive}
						onRestore={handleBulkRestore}
						onStart={handleBulkStart}
						onStop={handleBulkStop}
						onCancel={exitSelection}
					/>
				</SafeAreaView>
			) : showArchived ? null : (
				<View style={styles.actionsBar}>
					<Pressable
						style={({ pressed }) => [styles.addButton, pressed && styles.addButtonPressed]}
						onPress={() => navigateOnce('/ticket/new')}
						accessibilityRole="button"
						accessibilityLabel="Создать тикет"
					>
						<Text style={styles.addButtonText}>+ Новый тикет</Text>
					</Pressable>
				</View>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: '#fff',
	},
	headerActions: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
	},
	archiveHeaderButton: {
		padding: 4,
		marginRight: 8,
	},
	headerButtonPressed: {
		opacity: 0.6,
	},
	listContent: {
		paddingBottom: 16,
	},
	runningHeader: {
		paddingHorizontal: 16,
		paddingVertical: 8,
		backgroundColor: '#dbeafe',
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#bfdbfe',
	},
	runningHeaderText: {
		fontSize: 13,
		fontWeight: '600',
		color: '#1e40af',
	},
	runningDividerWrap: {
		paddingVertical: 14,
		backgroundColor: '#fff',
	},
	runningDivider: {
		height: 1,
		marginHorizontal: 24,
		backgroundColor: '#d1d5db',
	},
	empty: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		padding: 24,
		backgroundColor: '#fff',
	},
	emptyTitle: {
		fontSize: 18,
		fontWeight: '600',
		color: '#111827',
	},
	emptySubtitle: {
		marginTop: 8,
		fontSize: 14,
		color: '#6b7280',
		textAlign: 'center',
	},
	actionsBar: {
		paddingHorizontal: 16,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: '#e5e7eb',
		backgroundColor: '#fff',
	},
	selectionActionsSafe: {
		backgroundColor: '#fff',
	},
	addButton: {
		backgroundColor: '#111827',
		borderRadius: 10,
		paddingVertical: 12,
		alignItems: 'center',
		justifyContent: 'center',
	},
	addButtonPressed: {
		opacity: 0.85,
	},
	addButtonText: {
		color: '#fff',
		fontSize: 16,
		fontWeight: '600',
	},
});
