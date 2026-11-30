import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { RenameTagModal } from '$components/tag/RenameTagModal';
import { TagListItem } from '$components/tag/TagListItem';
import { allTagsLiveSelect, type TagListRow } from '$db/tags';
import { filterTagSuggestions } from '$lib/tags.utils';

export default function TagsScreen() {
	const { data: rows } = useLiveQuery(allTagsLiveSelect());
	const allTags = useMemo(() => rows ?? [], [rows]);

	const [query, setQuery] = useState('');
	const [showArchived, setShowArchived] = useState(false);
	const [editorOpen, setEditorOpen] = useState(false);
	const [editingTag, setEditingTag] = useState<TagListRow | null>(null);

	const visibleTags = useMemo(() => {
		const byArchive = showArchived
			? allTags.filter((tag) => tag.archivedAt != null)
			: allTags.filter((tag) => tag.archivedAt == null);
		return filterTagSuggestions(byArchive, query, []);
	}, [allTags, showArchived, query]);

	const openCreate = () => {
		setEditingTag(null);
		setEditorOpen(true);
	};

	const openEdit = (tag: TagListRow) => {
		setEditingTag(tag);
		setEditorOpen(true);
	};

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

			<View style={styles.tableHeader}>
				<Text style={[styles.tableHeaderText, styles.colorCol]}>Цвет</Text>
				<Text style={[styles.tableHeaderText, styles.nameCol]}>Название</Text>
				<Text style={[styles.tableHeaderText, styles.countCol]}>Тикеты</Text>
			</View>

			<FlatList
				data={visibleTags}
				keyExtractor={(item) => item.id}
				keyboardShouldPersistTaps="handled"
				renderItem={({ item }) => (
					<TagListItem
						name={item.name}
						color={item.color}
						ticketCount={item.ticketCount}
						archived={item.archivedAt != null}
						onPress={() => openEdit(item)}
					/>
				)}
				ListEmptyComponent={
					<Text style={styles.emptyHint}>
						{showArchived ? 'Архивных тегов нет' : 'Активных тегов нет'}
					</Text>
				}
			/>

			<View style={styles.actionsBar}>
				<Pressable
					style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
					onPress={openCreate}
					accessibilityRole="button"
					accessibilityLabel="Создать тег"
				>
					<Text style={styles.addButtonText}>+ Новый тег</Text>
				</Pressable>
			</View>

			{editorOpen ? (
				<RenameTagModal
					key={editingTag?.id ?? 'new'}
					tag={editingTag}
					allTags={allTags}
					onClose={() => {
						setEditorOpen(false);
						setEditingTag(null);
					}}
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
	tableHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 16,
		paddingVertical: 8,
		backgroundColor: '#f9fafb',
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
	},
	tableHeaderText: {
		fontSize: 12,
		fontWeight: '600',
		color: '#6b7280',
		textTransform: 'uppercase',
	},
	colorCol: {
		width: 44,
	},
	nameCol: {
		flex: 1,
		marginRight: 12,
	},
	countCol: {
		width: 64,
		textAlign: 'right',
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
	addButtonText: {
		color: '#fff',
		fontSize: 16,
		fontWeight: '600',
	},
});
