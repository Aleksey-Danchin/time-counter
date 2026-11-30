import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatMinutes } from '$lib/minutes.utils';

type DayHeaderProps = {
	date: string;
	totalMinutes: number;
	selectable?: boolean;
	selected: boolean;
	partiallySelected: boolean;
	onToggle: () => void;
};

/** Заголовок секции дня: в режиме выбора — чекбокс «весь день», дата и итог. */
export function DayHeader({
	date,
	totalMinutes,
	selectable = false,
	selected,
	partiallySelected,
	onToggle,
}: DayHeaderProps) {
	const label = selected
		? `Снять выбор со всех тикетов за ${date}`
		: `Выбрать все тикеты за ${date}`;

	return (
		<View style={styles.container}>
			{selectable ? (
				<Pressable
					onPress={onToggle}
					hitSlop={8}
					accessibilityRole="checkbox"
					accessibilityState={{ checked: selected ? true : partiallySelected ? 'mixed' : false }}
					accessibilityLabel={label}
					style={({ pressed }) => [styles.checkboxButton, pressed && styles.pressed]}
				>
					<Ionicons
						name={selected ? 'checkbox' : 'square-outline'}
						size={22}
						color={selected || partiallySelected ? '#2563eb' : '#9ca3af'}
					/>
				</Pressable>
			) : null}
			<Text style={styles.date}>{date}</Text>
			<Text style={styles.total}>{formatMinutes(totalMinutes)}</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		paddingHorizontal: 16,
		paddingVertical: 10,
		backgroundColor: '#f3f4f6',
	},
	checkboxButton: {
		width: 24,
		marginRight: 8,
		alignItems: 'center',
		justifyContent: 'center',
	},
	date: {
		flex: 1,
		fontSize: 15,
		fontWeight: '600',
		color: '#111827',
	},
	total: {
		fontSize: 14,
		color: '#4b5563',
		fontVariant: ['tabular-nums'],
	},
	pressed: {
		opacity: 0.6,
	},
});
