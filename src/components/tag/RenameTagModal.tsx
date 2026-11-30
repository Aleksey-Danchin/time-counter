import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import {
	Alert,
	Modal,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
	archiveTag,
	createTag,
	deleteTag,
	renameTag,
	unarchiveTag,
	updateTagColor,
	type TagListRow,
} from '$db/tags';
import {
	TAG_COLOR_PRESETS,
	checkTagRename,
	normalizeTagColor,
	randomTagColor,
} from '$lib/tags.utils';

import { formatTicketCount } from './TagListItem.utils';

type RenameTagModalProps = {
	/** `null` — режим создания нового тега; иначе редактирование существующего. */
	tag: TagListRow | null;
	allTags: TagListRow[];
	onClose: () => void;
};

const errorMessage = (error: unknown): string =>
	error instanceof Error ? error.message : 'Не удалось сохранить изменения';

/** Редактор тега (создание / редактирование): имя, цвет, действия в бургере, кнопка внизу. */
export function RenameTagModal({ tag, allTags, onClose }: RenameTagModalProps) {
	const isCreate = tag == null;
	const [name, setName] = useState(tag?.name ?? '');
	const [colorText, setColorText] = useState(
		() => tag?.color ?? (isCreate ? randomTagColor() : ''),
	);
	const [error, setError] = useState<string | null>(null);
	const [menuOpen, setMenuOpen] = useState(false);

	const isArchived = tag?.archivedAt != null;
	const normalizedColor = useMemo(() => normalizeTagColor(colorText), [colorText]);

	const runAction = (action: () => void) => {
		try {
			action();
			onClose();
		} catch (caught) {
			setError(errorMessage(caught));
		}
	};

	const handleSave = () => {
		setMenuOpen(false);
		if (normalizedColor === undefined) {
			setError('Цвет должен быть в формате #RRGGBB (например #3b82f6)');
			return;
		}

		if (isCreate) {
			runAction(() => {
				createTag(name, normalizedColor);
			});
			return;
		}

		const colorChanged = normalizedColor !== (tag.color ?? null);
		const check = checkTagRename(name, tag, allTags);
		switch (check.kind) {
			case 'empty':
				setError('Введите название тега');
				return;
			case 'unchanged':
				if (colorChanged) {
					runAction(() => {
						updateTagColor(tag.id, normalizedColor);
					});
				} else {
					onClose();
				}
				return;
			case 'conflict':
				setError(`Тег «${check.targetName}» уже существует`);
				return;
			case 'ok':
				runAction(() => {
					renameTag(tag.id, check.name);
					if (colorChanged) {
						updateTagColor(tag.id, normalizedColor);
					}
				});
				return;
		}
	};

	const handleToggleArchive = () => {
		if (!tag) {
			return;
		}
		setMenuOpen(false);
		runAction(() => {
			if (isArchived) {
				unarchiveTag(tag.id);
			} else {
				archiveTag(tag.id);
			}
		});
	};

	const handleDelete = () => {
		if (!tag) {
			return;
		}
		setMenuOpen(false);
		Alert.alert('Удалить тег?', `Тег «${tag.name}» будет удален и отвязан от тикетов.`, [
			{ text: 'Отмена', style: 'cancel' },
			{
				text: 'Удалить',
				style: 'destructive',
				onPress: () => runAction(() => deleteTag(tag.id)),
			},
		]);
	};

	return (
		<Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={onClose}>
			<SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
				<View style={styles.header}>
					<Pressable
						onPress={onClose}
						hitSlop={10}
						accessibilityRole="button"
						accessibilityLabel="Назад"
						style={styles.headerIconButton}
					>
						<Ionicons name="arrow-back" size={24} color="#111827" />
					</Pressable>
					<Text style={styles.headerTitle}>{isCreate ? 'Новый тег' : 'Тег'}</Text>
					{isCreate ? (
						<View style={styles.headerSpacer} />
					) : (
						<Pressable
							onPress={() => setMenuOpen(true)}
							hitSlop={10}
							accessibilityRole="button"
							accessibilityLabel="Действия"
							style={styles.headerIconButton}
						>
							<Ionicons name="menu" size={24} color="#111827" />
						</Pressable>
					)}
				</View>

				<ScrollView
					style={styles.flex}
					contentContainerStyle={styles.content}
					keyboardShouldPersistTaps="handled"
				>
					<Text style={styles.label}>Название</Text>
					<TextInput
						style={styles.input}
						value={name}
						onChangeText={(text) => {
							setName(text);
							setError(null);
						}}
						placeholder="Название тега"
						autoCapitalize="none"
						autoCorrect={false}
						accessibilityLabel="Название тега"
					/>

					<Text style={[styles.label, styles.sectionLabel]}>Цвет</Text>
					<View style={styles.swatchesWrap}>
						<Pressable
							onPress={() => {
								setColorText('');
								setError(null);
							}}
							accessibilityRole="button"
							accessibilityLabel="Без цвета"
							style={[
								styles.swatch,
								styles.swatchNone,
								normalizedColor === null && styles.swatchSelected,
							]}
						>
							<Text style={styles.swatchNoneText}>×</Text>
						</Pressable>
						{TAG_COLOR_PRESETS.map((preset) => (
							<Pressable
								key={preset}
								onPress={() => {
									setColorText(preset);
									setError(null);
								}}
								accessibilityRole="button"
								accessibilityLabel={`Цвет ${preset}`}
								style={[
									styles.swatch,
									{ backgroundColor: preset },
									normalizedColor === preset && styles.swatchSelected,
								]}
							/>
						))}
					</View>

					<View style={styles.colorInputRow}>
						<View
							style={[
								styles.colorPreview,
								normalizedColor ? { backgroundColor: normalizedColor } : styles.colorPreviewEmpty,
							]}
						/>
						<TextInput
							style={[styles.input, styles.colorInput]}
							value={colorText}
							onChangeText={(text) => {
								setColorText(text);
								setError(null);
							}}
							placeholder="#3b82f6 (необязательно)"
							autoCapitalize="none"
							autoCorrect={false}
							accessibilityLabel="Код цвета тега"
						/>
					</View>

					{error ? <Text style={styles.errorText}>{error}</Text> : null}

					{tag ? <Text style={styles.hint}>{formatTicketCount(tag.ticketCount)}</Text> : null}
				</ScrollView>

				<View style={styles.stickyFooter}>
					<Pressable style={styles.saveButton} onPress={handleSave} accessibilityRole="button">
						<Text style={styles.saveButtonText}>{isCreate ? 'Создать' : 'Сохранить'}</Text>
					</Pressable>
				</View>
			</SafeAreaView>

			<Modal
				visible={menuOpen}
				transparent
				animationType="fade"
				onRequestClose={() => setMenuOpen(false)}
			>
				<View style={styles.menuBackdrop}>
					<Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
					<SafeAreaView edges={['bottom']} style={styles.menuSheet}>
						<Pressable style={styles.menuItem} onPress={handleSave}>
							<Text style={styles.menuItemText}>Сохранить</Text>
						</Pressable>
						{!isCreate ? (
							<Pressable style={styles.menuItem} onPress={handleToggleArchive}>
								<Text style={styles.menuItemText}>
									{isArchived ? 'Вернуть из архива' : 'Архивировать'}
								</Text>
							</Pressable>
						) : null}
						{!isCreate ? (
							<Pressable style={styles.menuItem} onPress={handleDelete}>
								<Text style={styles.menuItemDanger}>Удалить тег</Text>
							</Pressable>
						) : null}
						<Pressable style={styles.menuItem} onPress={() => setMenuOpen(false)}>
							<Text style={styles.menuItemMuted}>Отмена</Text>
						</Pressable>
					</SafeAreaView>
				</View>
			</Modal>
		</Modal>
	);
}

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: '#fff',
	},
	flex: {
		flex: 1,
	},
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 8,
		paddingTop: 8,
		paddingBottom: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
	},
	headerIconButton: {
		minWidth: 44,
		padding: 8,
		alignItems: 'center',
		justifyContent: 'center',
	},
	headerSpacer: {
		minWidth: 44,
	},
	headerTitle: {
		fontSize: 16,
		fontWeight: '600',
		color: '#111827',
	},
	content: {
		padding: 16,
		paddingBottom: 24,
	},
	label: {
		marginBottom: 6,
		fontSize: 14,
		fontWeight: '600',
		color: '#111827',
	},
	sectionLabel: {
		marginTop: 18,
	},
	input: {
		borderWidth: 1,
		borderColor: '#d1d5db',
		borderRadius: 8,
		paddingHorizontal: 12,
		paddingVertical: 10,
		fontSize: 16,
		color: '#111827',
		backgroundColor: '#fff',
	},
	swatchesWrap: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 10,
		marginBottom: 12,
	},
	swatch: {
		width: 32,
		height: 32,
		borderRadius: 16,
		alignItems: 'center',
		justifyContent: 'center',
	},
	swatchNone: {
		borderWidth: 1,
		borderColor: '#d1d5db',
		backgroundColor: '#f9fafb',
	},
	swatchNoneText: {
		fontSize: 18,
		color: '#6b7280',
		lineHeight: 20,
	},
	swatchSelected: {
		borderWidth: 3,
		borderColor: '#111827',
	},
	colorInputRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
	},
	colorPreview: {
		width: 36,
		height: 36,
		borderRadius: 8,
		borderWidth: 1,
		borderColor: '#d1d5db',
	},
	colorPreviewEmpty: {
		backgroundColor: '#f9fafb',
	},
	colorInput: {
		flex: 1,
	},
	errorText: {
		marginTop: 8,
		color: '#b91c1c',
		fontSize: 13,
	},
	hint: {
		marginTop: 12,
		fontSize: 13,
		color: '#6b7280',
	},
	stickyFooter: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: '#e5e7eb',
		paddingHorizontal: 16,
		paddingTop: 10,
		paddingBottom: 24,
		backgroundColor: '#fff',
	},
	saveButton: {
		backgroundColor: '#111827',
		borderRadius: 10,
		paddingVertical: 14,
		alignItems: 'center',
	},
	saveButtonText: {
		color: '#fff',
		fontSize: 16,
		fontWeight: '600',
	},
	menuBackdrop: {
		flex: 1,
		backgroundColor: 'rgba(0,0,0,0.35)',
		justifyContent: 'flex-end',
	},
	menuSheet: {
		backgroundColor: '#fff',
		borderTopLeftRadius: 16,
		borderTopRightRadius: 16,
		overflow: 'hidden',
		zIndex: 1,
	},
	menuItem: {
		paddingHorizontal: 20,
		paddingVertical: 16,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
	},
	menuItemText: { fontSize: 16, fontWeight: '600', color: '#111827' },
	menuItemDanger: { fontSize: 16, fontWeight: '600', color: '#b91c1c' },
	menuItemMuted: { fontSize: 16, color: '#6b7280' },
});
