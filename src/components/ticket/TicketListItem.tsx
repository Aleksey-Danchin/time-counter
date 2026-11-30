import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import type { TagSummary } from '$db/tickets';
import { formatMinutes } from '$lib/minutes.utils';
import { formatElapsed } from '$lib/timer.utils';

import { displayTicketTitle } from './TicketListItem.utils';

type TicketListItemProps = {
	title: string | null;
	tags: TagSummary[];
	accountingMinutes: number;
	isRunning?: boolean;
	runningStartedAt?: number | null;
	selectionMode?: boolean;
	selected?: boolean;
	onPress: () => void;
	onLongPress?: () => void;
	onStart?: () => void;
	onStop?: () => void;
	onCheckboxDragStart?: (selected: boolean) => void;
	onCheckboxDragMove?: (pageY: number) => void;
	onCheckboxDragEnd?: () => void;
};

const SWIPE_TRIGGER_PX = 64;
const SWIPE_MAX_PX = 96;
/** Окно после долгого нажатия, в котором onPress игнорируется. */
const LONG_PRESS_GUARD_MS = 500;

function RunningElapsed({ startedAt }: { startedAt: number }) {
	const [nowMs, setNowMs] = useState(() => Date.now());

	useEffect(() => {
		const id = setInterval(() => setNowMs(Date.now()), 1000);
		return () => clearInterval(id);
	}, [startedAt]);

	return <Text style={styles.runningMinutes}>{formatElapsed(startedAt, nowMs)}</Text>;
}

/** Строка тикета в списке. Бегущий — синий фон, elapsed + pause. Свайп влево — старт таймера. */
export function TicketListItem({
	title,
	tags,
	accountingMinutes,
	isRunning = false,
	runningStartedAt = null,
	selectionMode = false,
	selected = false,
	onPress,
	onLongPress,
	onStart,
	onStop,
	onCheckboxDragStart,
	onCheckboxDragMove,
	onCheckboxDragEnd,
}: TicketListItemProps) {
	const [translateX] = useState(() => new Animated.Value(0));
	const longPressAtRef = useRef(0);
	const canSwipeStart = !isRunning && !selectionMode && onStart != null;

	// Протяжка по чекбоксам: перехватываем жест, чтобы список не скроллился.
	const checkboxPanResponder = useMemo(
		() =>
			PanResponder.create({
				onStartShouldSetPanResponder: () => true,
				onPanResponderGrant: () => {
					onCheckboxDragStart?.(selected);
				},
				onPanResponderMove: (event) => {
					onCheckboxDragMove?.(event.nativeEvent.pageY);
				},
				onPanResponderRelease: () => {
					onCheckboxDragEnd?.();
				},
				onPanResponderTerminate: () => {
					onCheckboxDragEnd?.();
				},
				onPanResponderTerminationRequest: () => false,
				onShouldBlockNativeResponder: () => true,
			}),
		[onCheckboxDragStart, onCheckboxDragMove, onCheckboxDragEnd, selected],
	);

	const handlePress = () => {
		// Некоторые платформы вызывают onPress после onLongPress — гасим такой «хвост».
		if (Date.now() - longPressAtRef.current < LONG_PRESS_GUARD_MS) {
			return;
		}
		onPress();
	};

	const handleLongPress = () => {
		if (!onLongPress) {
			return;
		}
		longPressAtRef.current = Date.now();
		onLongPress();
	};

	const panResponder = useMemo(
		() =>
			PanResponder.create({
				onMoveShouldSetPanResponder: (_event, gesture) =>
					canSwipeStart && gesture.dx < -10 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
				onPanResponderMove: (_event, gesture) => {
					const clamped = Math.max(-SWIPE_MAX_PX, Math.min(0, gesture.dx));
					translateX.setValue(clamped);
				},
				onPanResponderRelease: (_event, gesture) => {
					const triggered = gesture.dx <= -SWIPE_TRIGGER_PX;
					Animated.spring(translateX, {
						toValue: 0,
						useNativeDriver: true,
						bounciness: 6,
					}).start();
					if (triggered) {
						onStart?.();
					}
				},
				onPanResponderTerminate: () => {
					Animated.spring(translateX, {
						toValue: 0,
						useNativeDriver: true,
					}).start();
				},
			}),
		[canSwipeStart, translateX, onStart],
	);

	return (
		<View style={styles.swipeWrap}>
			{canSwipeStart ? (
				<View style={[StyleSheet.absoluteFill, styles.swipeUnderlay]} pointerEvents="none">
					<Ionicons name="play" size={20} color="#fff" />
				</View>
			) : null}
			<Animated.View
				style={{ transform: [{ translateX }] }}
				{...(canSwipeStart ? panResponder.panHandlers : {})}
			>
				<Pressable
					onPress={handlePress}
					onLongPress={onLongPress ? handleLongPress : undefined}
					delayLongPress={400}
					accessibilityState={{ selected }}
					style={({ pressed }) => [
						styles.container,
						isRunning && styles.running,
						selected && styles.selected,
						pressed && (isRunning ? styles.runningPressed : styles.pressed),
					]}
				>
					{selectionMode ? (
						<View
							style={styles.checkbox}
							{...checkboxPanResponder.panHandlers}
							accessibilityElementsHidden
							importantForAccessibility="no-hide-descendants"
						>
							<Ionicons
								name={selected ? 'checkbox' : 'square-outline'}
								size={22}
								color={selected ? '#2563eb' : '#9ca3af'}
							/>
						</View>
					) : null}
					<View style={styles.main}>
						<Text style={styles.title} numberOfLines={1}>
							{displayTicketTitle(title)}
						</Text>
						{tags.length > 0 ? (
							<Text style={styles.tags} numberOfLines={1}>
								{tags.map((tag) => tag.name).join(', ')}
							</Text>
						) : null}
					</View>
					{isRunning && runningStartedAt != null ? (
						<View style={styles.runningActions}>
							<RunningElapsed startedAt={runningStartedAt} />
							{onStop && !selectionMode ? (
								<Pressable
									onPress={(event) => {
										event.stopPropagation?.();
										onStop();
									}}
									hitSlop={8}
									accessibilityRole="button"
									accessibilityLabel="Остановить таймер"
									style={({ pressed }) => [styles.stopButton, pressed && styles.pressed]}
								>
									<Ionicons name="pause" size={20} color="#1d4ed8" />
								</Pressable>
							) : null}
						</View>
					) : (
						<Text style={styles.minutes}>{formatMinutes(accountingMinutes)}</Text>
					)}
				</Pressable>
			</Animated.View>
		</View>
	);
}

const styles = StyleSheet.create({
	swipeWrap: {
		position: 'relative',
		overflow: 'hidden',
		backgroundColor: '#2563eb',
	},
	swipeUnderlay: {
		alignItems: 'flex-end',
		justifyContent: 'center',
		paddingRight: 24,
	},
	container: {
		flexDirection: 'row',
		alignItems: 'center',
		// Небольшой отступ слева: чекбоксы тикетов стоят правее чекбоксов дней.
		paddingLeft: 28,
		paddingRight: 16,
		paddingVertical: 14,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
		backgroundColor: '#fff',
	},
	running: {
		backgroundColor: '#eff6ff',
	},
	selected: {
		backgroundColor: '#f3f4f6',
	},
	checkbox: {
		width: 24,
		marginRight: 12,
		alignItems: 'center',
		justifyContent: 'center',
		paddingVertical: 6,
		marginVertical: -6,
	},
	pressed: {
		backgroundColor: '#f9fafb',
	},
	runningPressed: {
		backgroundColor: '#dbeafe',
	},
	main: {
		flex: 1,
		marginRight: 12,
	},
	title: {
		fontSize: 16,
		fontWeight: '500',
		color: '#111827',
	},
	tags: {
		marginTop: 4,
		fontSize: 13,
		color: '#6b7280',
	},
	minutes: {
		fontSize: 14,
		color: '#374151',
		fontVariant: ['tabular-nums'],
	},
	runningActions: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
	},
	runningMinutes: {
		fontSize: 14,
		fontWeight: '600',
		color: '#1d4ed8',
		fontVariant: ['tabular-nums'],
	},
	stopButton: {
		padding: 4,
	},
});
