import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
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
	onPress: () => void;
	onStart?: () => void;
	onStop?: () => void;
};

const SWIPE_TRIGGER_PX = 64;
const SWIPE_MAX_PX = 96;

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
	onPress,
	onStart,
	onStop,
}: TicketListItemProps) {
	const [translateX] = useState(() => new Animated.Value(0));
	const canSwipeStart = !isRunning && onStart != null;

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
					onPress={onPress}
					style={({ pressed }) => [
						styles.container,
						isRunning && styles.running,
						pressed && (isRunning ? styles.runningPressed : styles.pressed),
					]}
				>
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
							{onStop ? (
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
		paddingHorizontal: 16,
		paddingVertical: 14,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
		backgroundColor: '#fff',
	},
	running: {
		backgroundColor: '#eff6ff',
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
