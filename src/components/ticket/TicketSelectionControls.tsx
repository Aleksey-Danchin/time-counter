import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SelectionActionState } from '$lib/ticketSelection.utils';

type IconName = ComponentProps<typeof Ionicons>['name'];

type ActionsProps = {
	archivedView: boolean;
	state: SelectionActionState;
	onDelete: () => void;
	onArchive: () => void;
	onRestore: () => void;
	onStart: () => void;
	onStop: () => void;
	onCancel: () => void;
};

type ActionButtonProps = {
	icon: IconName;
	label: string;
	disabled?: boolean;
	danger?: boolean;
	neutral?: boolean;
	onPress: () => void;
};

function ActionButton({
	icon,
	label,
	disabled = false,
	danger = false,
	neutral = false,
	onPress,
}: ActionButtonProps) {
	const color = disabled ? '#9ca3af' : danger ? '#b91c1c' : neutral ? '#6b7280' : '#111827';

	return (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={{ disabled }}
			style={({ pressed }) => [
				styles.actionButton,
				neutral && styles.actionButtonNeutral,
				pressed && !disabled && styles.pressed,
			]}
		>
			<Ionicons name={icon} size={22} color={color} />
			<Text style={[styles.actionLabel, { color }]} numberOfLines={1}>
				{label}
			</Text>
		</Pressable>
	);
}

/** Нижняя панель массовых действий. В архиве — «Вернуть» и «Удалить»; «Отмена» — всегда. */
export function TicketSelectionActionsBar({
	archivedView,
	state,
	onDelete,
	onArchive,
	onRestore,
	onStart,
	onStop,
	onCancel,
}: ActionsProps) {
	return (
		<View style={styles.actionsBar}>
			{archivedView ? (
				<ActionButton
					icon="arrow-undo-outline"
					label="Вернуть"
					disabled={!state.canRestore}
					onPress={onRestore}
				/>
			) : (
				<>
					<ActionButton
						icon="play"
						label="Запустить"
						disabled={!state.canStart}
						onPress={onStart}
					/>
					<ActionButton
						icon="pause"
						label="Остановить"
						disabled={!state.canStop}
						onPress={onStop}
					/>
					<ActionButton
						icon="archive-outline"
						label="В архив"
						disabled={!state.canArchive}
						onPress={onArchive}
					/>
				</>
			)}
			<ActionButton
				icon="trash-outline"
				label="Удалить"
				disabled={!state.canDelete}
				danger
				onPress={onDelete}
			/>
			<ActionButton icon="close" label="Отмена" neutral onPress={onCancel} />
		</View>
	);
}

const styles = StyleSheet.create({
	actionsBar: {
		flexDirection: 'row',
		alignItems: 'stretch',
		paddingHorizontal: 8,
		paddingVertical: 8,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: '#e5e7eb',
		backgroundColor: '#fff',
	},
	actionButton: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 2,
		paddingVertical: 6,
	},
	actionButtonNeutral: {
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: '#e5e7eb',
	},
	actionLabel: {
		fontSize: 11,
		fontWeight: '500',
	},
	pressed: {
		opacity: 0.6,
	},
});
