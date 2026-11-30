import { Pressable, StyleSheet, Text, View } from 'react-native';

type TagListItemProps = {
	name: string;
	color?: string | null;
	ticketCount: number;
	archived: boolean;
	onPress: () => void;
};

/** Строка таблицы тегов: цвет | название | количество тикетов. */
export function TagListItem({ name, color, ticketCount, archived, onPress }: TagListItemProps) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`Тег ${name}`}
			style={({ pressed }) => [styles.row, pressed && styles.pressed]}
		>
			<View style={styles.colorCol}>
				<View
					style={[styles.colorDot, color ? { backgroundColor: color } : styles.colorDotEmpty]}
				/>
			</View>
			<Text style={[styles.nameCol, archived && styles.archivedName]} numberOfLines={1}>
				{name}
			</Text>
			<Text style={styles.countCol}>{ticketCount}</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 16,
		paddingVertical: 14,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
		backgroundColor: '#fff',
	},
	pressed: {
		backgroundColor: '#f9fafb',
	},
	colorCol: {
		width: 44,
		alignItems: 'flex-start',
		justifyContent: 'center',
	},
	colorDot: {
		width: 16,
		height: 16,
		borderRadius: 8,
	},
	colorDotEmpty: {
		borderWidth: 1,
		borderColor: '#d1d5db',
		backgroundColor: '#f9fafb',
	},
	nameCol: {
		flex: 1,
		fontSize: 16,
		fontWeight: '500',
		color: '#111827',
		marginRight: 12,
	},
	archivedName: {
		color: '#9ca3af',
	},
	countCol: {
		width: 64,
		textAlign: 'right',
		fontSize: 15,
		color: '#374151',
		fontVariant: ['tabular-nums'],
	},
});
