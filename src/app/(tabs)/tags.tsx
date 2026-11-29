import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { MergeTagModal } from '$components/tag/MergeTagModal';
import { RenameTagModal } from '$components/tag/RenameTagModal';
import { TagListItem } from '$components/tag/TagListItem';
import { allTagsLiveSelect, type TagListRow } from '$db/tags';
import { filterTagSuggestions } from '$lib/tags.utils';

export default function TagsScreen() {
	const { data: rows } = useLiveQuery(allTagsLiveSelect());
	const allTags = useMemo(() => rows ?? [], [rows]);

	const [query, setQuery] = useState('');
	const [showArchived, setShowArchived] = useState(false);
	const [editingTag, setEditingTag] = useState<TagListRow | null>(null);
	const [mergeSource, setMergeSource] = useState<TagListRow | null>(null);

	const visibleTags = useMemo(() => {
		const byArchive = showArchived ? allTags : allTags.filter((tag) => tag.archivedAt == null);
		return filterTagSuggestions(byArchive, query, []);
	}, [allTags, showArchived, query]);

	const hasAnyTags = allTags.length > 0;

	return (
		<View style={styles.screen}>
			<View style={styles.toolbar}>
				<TextInput
					style={styles.search}
					value={query}
					onChangeText={setQuery}
					placeholder="Поиск тегов"
					autoCapitalize="none"
					autoCorrect={false}
					accessibilityLabel="Поиск тегов"
				/>
				<Pressable
					onPress={() => setShowArchived((value) => !value)}
					accessibilityRole="switch"
					accessibilityState={{ checked: showArchived }}
					style={({ pressed }) => [
						styles.archiveToggle,
						showArchived && styles.archiveToggleActive,
						pressed && styles.pressed,
					]}
				>
					<Text style={[styles.archiveToggleText, showArchived && styles.archiveToggleTextActive]}>
						Архивные
					</Text>
				</Pressable>
			</View>

			{hasAnyTags ? (
				<FlatList
					data={visibleTags}
					keyExtractor={(item) => item.id}
					keyboardShouldPersistTaps="handled"
					renderItem={({ item }) => (
						<TagListItem
							name={item.name}
							ticketCount={item.ticketCount}
							archived={item.archivedAt != null}
							onPress={() => setEditingTag(item)}
						/>
					)}
					ListEmptyComponent={
						<Text style={styles.emptyHint}>
							{showArchived ? 'Ничего не найдено' : 'Активных тегов не найдено'}
						</Text>
					}
				/>
			) : (
				<View style={styles.empty}>
					<Text style={styles.emptyTitle}>Тегов пока нет</Text>
					<Text style={styles.emptySubtitle}>Теги создаются в редакторе тикета</Text>
				</View>
			)}

			{editingTag ? (
				<RenameTagModal
					key={editingTag.id}
					tag={editingTag}
					allTags={allTags}
					onClose={() => setEditingTag(null)}
					onMergeRequested={(tag) => {
						setEditingTag(null);
						setMergeSource(tag);
					}}
				/>
			) : null}

			{mergeSource ? (
				<MergeTagModal
					key={mergeSource.id}
					source={mergeSource}
					allTags={allTags}
					onClose={() => setMergeSource(null)}
				/>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: '#fff',
	},
	toolbar: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingHorizontal: 16,
		paddingVertical: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
	},
	search: {
		flex: 1,
		borderWidth: 1,
		borderColor: '#d1d5db',
		borderRadius: 8,
		paddingHorizontal: 12,
		paddingVertical: 10,
		fontSize: 16,
		color: '#111827',
		backgroundColor: '#fff',
	},
	archiveToggle: {
		borderWidth: 1,
		borderColor: '#d1d5db',
		borderRadius: 8,
		paddingHorizontal: 12,
		paddingVertical: 10,
	},
	archiveToggleActive: {
		backgroundColor: '#111827',
		borderColor: '#111827',
	},
	archiveToggleText: {
		fontSize: 14,
		fontWeight: '600',
		color: '#374151',
	},
	archiveToggleTextActive: {
		color: '#fff',
	},
	pressed: {
		opacity: 0.85,
	},
	emptyHint: {
		padding: 24,
		textAlign: 'center',
		fontSize: 14,
		color: '#6b7280',
	},
	empty: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		padding: 24,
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
});
