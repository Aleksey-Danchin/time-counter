import { useMemo, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mergeTags, type TagListRow } from '$db/tags';
import { filterTagSuggestions } from '$lib/tags.utils';

import { TagListItem } from './TagListItem';
import { formatTicketCount } from './TagListItem.utils';

type MergeTagModalProps = {
	/** Тег, который будет заменен. Модалка монтируется только при наличии тега. */
	source: TagListRow;
	allTags: TagListRow[];
	onClose: () => void;
};

/** Выбор целевого тега для объединения. Исходный тег удаляется, его тикеты переходят к цели. */
export function MergeTagModal({ source, allTags, onClose }: MergeTagModalProps) {
	const insets = useSafeAreaInsets();
	const [query, setQuery] = useState('');

	const candidates = useMemo(
		() =>
			filterTagSuggestions(
				allTags.filter((tag) => tag.id !== source.id),
				query,
				[],
			),
		[allTags, source.id, query],
	);

	const handleSelect = (target: TagListRow) => {
		Alert.alert(
			'Объединить теги',
			`${formatTicketCount(source.ticketCount)} с тегом «${source.name}» получат тег «${target.name}». Тег «${source.name}» будет удален.`,
			[
				{ text: 'Отмена', style: 'cancel' },
				{
					text: 'Объединить',
					onPress: () => {
						try {
							mergeTags(source.id, target.id);
							onClose();
						} catch (error) {
							Alert.alert(
								'Теги',
								error instanceof Error ? error.message : 'Не удалось объединить теги',
							);
						}
					},
				},
			],
		);
	};

	return (
		<Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={onClose}>
			<View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) }]}>
				<View style={styles.header}>
					<Pressable onPress={onClose} hitSlop={8}>
						<Text style={styles.headerAction}>Отмена</Text>
					</Pressable>
					<Text style={styles.headerTitle} numberOfLines={1}>
						Объединить «{source.name}»
					</Text>
					<View style={styles.headerSpacer} />
				</View>

				<TextInput
					style={styles.search}
					value={query}
					onChangeText={setQuery}
					placeholder="Найти тег, на который заменить"
					autoCapitalize="none"
					autoCorrect={false}
					accessibilityLabel="Поиск тега для объединения"
				/>

				<FlatList
					data={candidates}
					keyExtractor={(item) => item.id}
					keyboardShouldPersistTaps="handled"
					contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
					renderItem={({ item }) => (
						<TagListItem
							name={item.name}
							ticketCount={item.ticketCount}
							archived={item.archivedAt != null}
							onPress={() => handleSelect(item)}
						/>
					)}
					ListEmptyComponent={<Text style={styles.empty}>Подходящих тегов нет</Text>}
				/>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: '#fff',
	},
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 16,
		paddingBottom: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
	},
	headerTitle: {
		flexShrink: 1,
		fontSize: 16,
		fontWeight: '600',
		color: '#111827',
	},
	headerAction: {
		fontSize: 16,
		color: '#6b7280',
		minWidth: 64,
	},
	headerSpacer: {
		minWidth: 64,
	},
	search: {
		margin: 16,
		borderWidth: 1,
		borderColor: '#d1d5db',
		borderRadius: 8,
		paddingHorizontal: 12,
		paddingVertical: 10,
		fontSize: 16,
		color: '#111827',
		backgroundColor: '#fff',
	},
	empty: {
		padding: 24,
		textAlign: 'center',
		fontSize: 14,
		color: '#6b7280',
	},
});
