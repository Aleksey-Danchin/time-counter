import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { archiveTag, mergeTags, renameTag, unarchiveTag, type TagListRow } from '$db/tags';
import { checkTagRename, isProtectedTagName } from '$lib/tags.utils';

import { formatTicketCount } from './TagListItem.utils';

type RenameTagModalProps = {
	/** Тег, который редактируем. Модалка монтируется только при наличии тега. */
	tag: TagListRow;
	allTags: TagListRow[];
	onClose: () => void;
	/** Пользователь выбрал объединение: родитель закроет эту модалку и откроет выбор цели. */
	onMergeRequested: (tag: TagListRow) => void;
};

const errorMessage = (error: unknown): string =>
	error instanceof Error ? error.message : 'Не удалось сохранить изменения';

/** Редактирование тега: переименование, архивация, запуск объединения. */
export function RenameTagModal({ tag, allTags, onClose, onMergeRequested }: RenameTagModalProps) {
	const insets = useSafeAreaInsets();
	const [name, setName] = useState(tag.name);
	const [error, setError] = useState<string | null>(null);

	const isProtected = isProtectedTagName(tag.name);
	const isArchived = tag.archivedAt != null;

	const runAction = (action: () => void) => {
		try {
			action();
			onClose();
		} catch (caught) {
			setError(errorMessage(caught));
		}
	};

	const handleSave = () => {
		const check = checkTagRename(name, tag, allTags);
		switch (check.kind) {
			case 'protected':
				setError('Системный тег нельзя переименовать');
				return;
			case 'empty':
				setError('Введите название тега');
				return;
			case 'unchanged':
				onClose();
				return;
			case 'conflict':
				Alert.alert(
					'Такой тег уже есть',
					`Тег «${check.targetName}» уже существует. Объединить «${tag.name}» с ним? Тикеты получат «${check.targetName}», тег «${tag.name}» будет удален.`,
					[
						{ text: 'Отмена', style: 'cancel' },
						{
							text: 'Объединить',
							onPress: () => runAction(() => mergeTags(tag.id, check.targetId)),
						},
					],
				);
				return;
			case 'ok':
				runAction(() => {
					renameTag(tag.id, check.name);
				});
				return;
		}
	};

	const handleToggleArchive = () => {
		runAction(() => {
			if (isArchived) {
				unarchiveTag(tag.id);
			} else {
				archiveTag(tag.id);
			}
		});
	};

	return (
		<Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={onClose}>
			<View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) }]}>
				<View style={styles.header}>
					<Pressable onPress={onClose} hitSlop={8}>
						<Text style={styles.headerAction}>Отмена</Text>
					</Pressable>
					<Text style={styles.headerTitle}>Тег</Text>
					<Pressable onPress={handleSave} hitSlop={8} disabled={isProtected}>
						<Text style={[styles.headerActionStrong, isProtected && styles.disabled]}>
							Сохранить
						</Text>
					</Pressable>
				</View>

				<View style={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
					<Text style={styles.label}>Название</Text>
					<TextInput
						style={styles.input}
						value={name}
						onChangeText={(text) => {
							setName(text);
							setError(null);
						}}
						editable={!isProtected}
						autoCapitalize="none"
						autoCorrect={false}
						accessibilityLabel="Название тега"
					/>
					{error ? <Text style={styles.errorText}>{error}</Text> : null}

					<Text style={styles.hint}>{formatTicketCount(tag.ticketCount)}</Text>

					{isProtected ? (
						<Text style={styles.hint}>
							Системный тег нельзя переименовать или архивировать. Его можно объединить с другим
							тегом.
						</Text>
					) : null}

					<Pressable
						style={styles.actionButton}
						onPress={() => onMergeRequested(tag)}
						accessibilityRole="button"
					>
						<Text style={styles.actionButtonText}>Объединить с другим тегом</Text>
					</Pressable>

					{isProtected ? null : (
						<Pressable
							style={styles.actionButton}
							onPress={handleToggleArchive}
							accessibilityRole="button"
						>
							<Text style={styles.actionButtonText}>
								{isArchived ? 'Вернуть из архива' : 'Архивировать'}
							</Text>
						</Pressable>
					)}
				</View>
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
		fontSize: 16,
		fontWeight: '600',
		color: '#111827',
	},
	headerAction: {
		fontSize: 16,
		color: '#6b7280',
		minWidth: 64,
	},
	headerActionStrong: {
		fontSize: 16,
		fontWeight: '600',
		color: '#2563eb',
		minWidth: 64,
		textAlign: 'right',
	},
	disabled: {
		color: '#9ca3af',
	},
	content: {
		padding: 16,
	},
	label: {
		marginBottom: 6,
		fontSize: 14,
		fontWeight: '600',
		color: '#111827',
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
	actionButton: {
		marginTop: 24,
		borderWidth: 1,
		borderColor: '#d1d5db',
		borderRadius: 10,
		paddingVertical: 14,
		alignItems: 'center',
	},
	actionButtonText: {
		fontSize: 16,
		fontWeight: '600',
		color: '#111827',
	},
});
