import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tagSubtitle } from './TagListItem.utils';

type TagListItemProps = {
	name: string;
	ticketCount: number;
	archived: boolean;
	onPress: () => void;
};

/** Строка тега на экране тегов. */
export function TagListItem({ name, ticketCount, archived, onPress }: TagListItemProps) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`Тег ${name}`}
			style={({ pressed }) => [styles.container, pressed && styles.pressed]}
		>
			<View style={styles.main}>
				<Text style={[styles.name, archived && styles.archivedName]} numberOfLines={1}>
					{name}
				</Text>
				<Text style={styles.subtitle}>{tagSubtitle(ticketCount, archived)}</Text>
			</View>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	container: {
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
	main: {
		flex: 1,
	},
	name: {
		fontSize: 16,
		fontWeight: '500',
		color: '#111827',
	},
	archivedName: {
		color: '#9ca3af',
	},
	subtitle: {
		marginTop: 4,
		fontSize: 13,
		color: '#6b7280',
	},
});
