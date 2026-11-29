import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, type Href } from 'expo-router';
import { useMemo, useRef } from 'react';
import { Alert, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { DayHeader } from '$components/ticket/DayHeader';
import { TicketListItem } from '$components/ticket/TicketListItem';
import { activeTimerLiveSelect, startTimerOnTicket, stopTimer } from '$db/activeTimer';
import { loadTagsForTicketIds, ticketsLiveSelect, type TicketWithTags } from '$db/tickets';
import { groupTicketsByDay } from '$lib/tickets.utils';

type TicketSection =
	| { kind: 'running'; key: string; data: TicketWithTags[] }
	| { kind: 'day'; key: string; date: string; totalMinutes: number; data: TicketWithTags[] };

const NAV_DEBOUNCE_MS = 400;

export default function TicketsScreen() {
	const { data: ticketRows } = useLiveQuery(ticketsLiveSelect());
	const { data: timerRows } = useLiveQuery(activeTimerLiveSelect());
	const lastNavAtRef = useRef(0);

	const navigateOnce = (href: Href) => {
		const now = Date.now();
		if (now - lastNavAtRef.current < NAV_DEBOUNCE_MS) {
			return;
		}
		lastNavAtRef.current = now;
		router.navigate(href);
	};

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

	const sections = useMemo<TicketSection[]>(() => {
		const result: TicketSection[] = [];
		const runningTickets = ticketsWithTags.filter((ticket) => timersByTicket.has(ticket.id));
		if (runningTickets.length > 0) {
			result.push({ kind: 'running', key: 'running', data: runningTickets });
		}
		for (const day of groupTicketsByDay(ticketsWithTags)) {
			result.push({
				kind: 'day',
				key: day.date,
				date: day.date,
				totalMinutes: day.totalMinutes,
				data: day.data,
			});
		}
		return result;
	}, [ticketsWithTags, timersByTicket]);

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

	return (
		<View style={styles.screen}>
			{sections.length === 0 ? (
				<View style={styles.empty}>
					<Text style={styles.emptyTitle}>Тикетов пока нет</Text>
					<Text style={styles.emptySubtitle}>Нажмите «+ Новый тикет» или play в шапке</Text>
				</View>
			) : (
				<SectionList<TicketWithTags, TicketSection>
					sections={sections}
					keyExtractor={(item, index) => `${item.id}-${index}`}
					stickySectionHeadersEnabled
					renderSectionHeader={({ section }) =>
						section.kind === 'running' ? (
							<View style={styles.runningHeader}>
								<Text style={styles.runningHeaderText}>Активные таймеры</Text>
							</View>
						) : (
							<DayHeader date={section.date} totalMinutes={section.totalMinutes} />
						)
					}
					renderSectionFooter={({ section }) =>
						section.kind === 'running' ? (
							<View style={styles.runningDividerWrap}>
								<View style={styles.runningDivider} />
							</View>
						) : null
					}
					renderItem={({ item }) => {
						const startedAt = timersByTicket.get(item.id);
						const isRunning = startedAt != null;
						return (
							<TicketListItem
								title={item.title}
								tags={item.tags}
								accountingMinutes={item.accountingMinutes}
								isRunning={isRunning}
								runningStartedAt={startedAt ?? null}
								onPress={() => navigateOnce(`/ticket/${item.id}`)}
								onStart={!isRunning ? () => handleStart(item.id) : undefined}
								onStop={isRunning ? () => handleStop(item.id) : undefined}
							/>
						);
					}}
					contentContainerStyle={styles.listContent}
				/>
			)}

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
		</View>
	);
}

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: '#fff',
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
