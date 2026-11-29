import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, {
	DateTimePickerAndroid,
	type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import {
	Modal,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
	type LayoutChangeEvent,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { INTERVAL_EDITOR_ERROR_LABELS } from './IntervalEditorModal.utils';
import {
	defaultFinishMs,
	defaultHourAlignedStartMs,
	formatDatePart,
	formatTimePart,
	labelWithWeekday,
	mergeDateAndTime,
	parseAccountingDateLocal,
	toAccountingDate,
} from '$lib/dates.utils';
import { validateIntervalDraft, type IntervalDraft } from '$lib/intervals.utils';
import { formatMinutes, parseMinutes } from '$lib/minutes.utils';
import type { TicketMode } from '$lib/tickets.utils';

export type IntervalEditorValue = IntervalDraft & { id?: string };

type IntervalEditorModalProps = {
	visible: boolean;
	initial?: IntervalEditorValue | null;
	/** Открытый (бегущий) отрезок — только просмотр границ. */
	readOnlyBounds?: boolean;
	onClose: () => void;
	onSave: (draft: IntervalEditorValue) => void;
	onDelete?: () => void;
};

type PickerTarget = 'startDate' | 'startTime' | 'finishDate' | 'finishTime' | 'date';

/** Модалка создания/редактирования отрезка: 2 свайп-страницы (дата / интервал). */
export function IntervalEditorModal({
	visible,
	initial,
	readOnlyBounds = false,
	onClose,
	onSave,
	onDelete,
}: IntervalEditorModalProps) {
	const pagesRef = useRef<ComponentRef<typeof ScrollView>>(null);
	const [pageWidth, setPageWidth] = useState(0);
	const [mode, setMode] = useState<TicketMode>(() => initial?.mode ?? 'date');
	const [start, setStart] = useState<number | null>(() => initial?.start ?? null);
	const [finish, setFinish] = useState<number | null>(() => initial?.finish ?? null);
	const [accountingDate, setAccountingDate] = useState(
		() => initial?.accountingDate ?? toAccountingDate(new Date()),
	);
	const [minutesText, setMinutesText] = useState(() =>
		initial?.accountingMinutes != null ? formatMinutes(initial.accountingMinutes) : '',
	);
	const [errors, setErrors] = useState<string[]>([]);
	const [iosPickerTarget, setIosPickerTarget] = useState<PickerTarget | null>(null);

	const parsedMinutes = useMemo(() => parseMinutes(minutesText), [minutesText]);

	const accountingWeekdayDate = parseAccountingDateLocal(accountingDate);
	const startDate = start != null ? new Date(start) : new Date(defaultHourAlignedStartMs());
	const finishDate =
		finish != null ? new Date(finish) : new Date(defaultFinishMs(startDate.getTime()));

	const switchMode = (next: TicketMode) => {
		if (next === mode || readOnlyBounds) {
			return;
		}
		setMode(next);
		setErrors([]);
		if (next === 'date') {
			setStart(null);
			setFinish(null);
			return;
		}
		const nextStart = start ?? defaultHourAlignedStartMs();
		const nextFinish = finish && finish > nextStart ? finish : defaultFinishMs(nextStart);
		setStart(nextStart);
		setFinish(nextFinish);
	};

	const onPagesLayout = (event: LayoutChangeEvent) => {
		const width = Math.round(event.nativeEvent.layout.width);
		if (width > 0 && width !== pageWidth) {
			setPageWidth(width);
		}
	};

	const onPagesMomentumEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
		if (pageWidth <= 0 || readOnlyBounds) {
			return;
		}
		const pageIndex = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
		switchMode(pageIndex === 1 ? 'interval' : 'date');
	};

	const applyPickerValue = (target: PickerTarget, selected: Date) => {
		if (readOnlyBounds && target !== 'date') {
			return;
		}
		if (target === 'date') {
			setAccountingDate(toAccountingDate(selected));
			return;
		}
		if (target === 'startDate' || target === 'startTime') {
			const base = new Date(start ?? defaultHourAlignedStartMs());
			const nextStartDate =
				target === 'startDate'
					? mergeDateAndTime(selected, base)
					: mergeDateAndTime(base, selected);
			const nextStart = nextStartDate.getTime();
			const nextFinish = finish != null && finish > nextStart ? finish : defaultFinishMs(nextStart);
			setStart(nextStart);
			setFinish(nextFinish);
			return;
		}
		const baseFinish = new Date(finish ?? defaultFinishMs(start ?? defaultHourAlignedStartMs()));
		const nextFinishDate =
			target === 'finishDate'
				? mergeDateAndTime(selected, baseFinish)
				: mergeDateAndTime(baseFinish, selected);
		setFinish(nextFinishDate.getTime());
	};

	const pickerDateForTarget = (target: PickerTarget): Date => {
		if (target === 'date') {
			return parseAccountingDateLocal(accountingDate);
		}
		if (target === 'startDate' || target === 'startTime') {
			return new Date(start ?? defaultHourAlignedStartMs());
		}
		return new Date(finish ?? defaultFinishMs(start ?? defaultHourAlignedStartMs()));
	};

	const pickerModeForTarget = (target: PickerTarget): 'date' | 'time' => {
		return target === 'startTime' || target === 'finishTime' ? 'time' : 'date';
	};

	const openPicker = (target: PickerTarget) => {
		if (readOnlyBounds && target !== 'date') {
			return;
		}
		if (Platform.OS === 'android') {
			DateTimePickerAndroid.open({
				value: pickerDateForTarget(target),
				mode: pickerModeForTarget(target),
				is24Hour: true,
				onChange: (event, selected) => {
					if (event.type !== 'set' || !selected) {
						return;
					}
					applyPickerValue(target, selected);
				},
			});
			return;
		}
		setIosPickerTarget(target);
	};

	const onIosPickerChange = (event: DateTimePickerEvent, selected?: Date) => {
		if (event.type === 'dismissed' || !selected || iosPickerTarget == null) {
			return;
		}
		applyPickerValue(iosPickerTarget, selected);
	};

	const handleSave = () => {
		const draft: IntervalEditorValue = {
			id: initial?.id,
			mode,
			start: mode === 'interval' ? start : null,
			finish: mode === 'interval' ? finish : null,
			accountingMinutes: mode === 'date' ? parsedMinutes : null,
			accountingDate: mode === 'date' ? accountingDate : null,
		};
		const validationErrors = validateIntervalDraft(draft);
		if (validationErrors.length > 0) {
			setErrors(validationErrors.map((code) => INTERVAL_EDITOR_ERROR_LABELS[code]));
			return;
		}
		onSave(draft);
	};

	return (
		<Modal
			visible={visible}
			animationType="slide"
			presentationStyle="pageSheet"
			onRequestClose={onClose}
		>
			<SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
				<View style={styles.header}>
					<Pressable
						onPress={onClose}
						hitSlop={10}
						accessibilityRole="button"
						accessibilityLabel="Назад"
						style={styles.headerBack}
					>
						<Ionicons name="arrow-back" size={24} color="#111827" />
					</Pressable>
					<Text style={styles.headerTitle}>{initial?.id ? 'Отрезок' : 'Новый отрезок'}</Text>
					<View style={styles.headerSpacer} />
				</View>

				<View style={styles.flex} onLayout={onPagesLayout}>
					{pageWidth > 0 ? (
						<ScrollView
							ref={pagesRef}
							key={`iv-${pageWidth}-${readOnlyBounds}`}
							horizontal
							pagingEnabled
							scrollEnabled={!readOnlyBounds}
							showsHorizontalScrollIndicator={false}
							onMomentumScrollEnd={onPagesMomentumEnd}
							keyboardShouldPersistTaps="handled"
							decelerationRate="fast"
							snapToInterval={pageWidth}
							snapToAlignment="start"
							disableIntervalMomentum
							contentOffset={{ x: mode === 'interval' ? pageWidth : 0, y: 0 }}
						>
							{/* Page 1: дата + длительность */}
							<ScrollView
								style={{ width: pageWidth }}
								contentContainerStyle={styles.page}
								keyboardShouldPersistTaps="handled"
							>
								<Text style={styles.label}>
									{labelWithWeekday('Дата учета', accountingWeekdayDate)}
								</Text>
								<Pressable style={styles.pickerButton} onPress={() => openPicker('date')}>
									<Text style={styles.pickerButtonText}>{accountingDate}</Text>
								</Pressable>

								<Text style={styles.label}>Длительность</Text>
								<TextInput
									style={styles.input}
									value={minutesText}
									onChangeText={setMinutesText}
									placeholder="90, 1:30, 95 минут"
									autoCapitalize="none"
									autoCorrect={false}
								/>

								{errors.map((error) => (
									<Text key={error} style={styles.errorText}>
										{error}
									</Text>
								))}
							</ScrollView>

							{/* Page 2: старт + финиш */}
							<ScrollView
								style={{ width: pageWidth }}
								contentContainerStyle={styles.page}
								keyboardShouldPersistTaps="handled"
							>
								<Text style={styles.label}>{labelWithWeekday('Старт', startDate)}</Text>
								<View style={styles.dateTimeRow}>
									<Pressable
										style={[styles.pickerButton, styles.dateButton]}
										onPress={() => openPicker('startDate')}
										disabled={readOnlyBounds}
									>
										<Text style={styles.pickerButtonText}>
											{start != null ? formatDatePart(start) : 'Дата'}
										</Text>
									</Pressable>
									<Pressable
										style={[styles.pickerButton, styles.timeButton]}
										onPress={() => openPicker('startTime')}
										disabled={readOnlyBounds}
									>
										<Text style={styles.pickerButtonText}>
											{start != null ? formatTimePart(start) : 'Время'}
										</Text>
									</Pressable>
								</View>

								<Text style={styles.label}>{labelWithWeekday('Финиш', finishDate)}</Text>
								<View style={styles.dateTimeRow}>
									<Pressable
										style={[styles.pickerButton, styles.dateButton]}
										onPress={() => openPicker('finishDate')}
										disabled={readOnlyBounds}
									>
										<Text style={styles.pickerButtonText}>
											{finish != null ? formatDatePart(finish) : 'Дата'}
										</Text>
									</Pressable>
									<Pressable
										style={[styles.pickerButton, styles.timeButton]}
										onPress={() => openPicker('finishTime')}
										disabled={readOnlyBounds}
									>
										<Text style={styles.pickerButtonText}>
											{finish != null ? formatTimePart(finish) : 'Время'}
										</Text>
									</Pressable>
								</View>

								{errors.map((error) => (
									<Text key={error} style={styles.errorText}>
										{error}
									</Text>
								))}
							</ScrollView>
						</ScrollView>
					) : (
						<View style={styles.flex} />
					)}

					{Platform.OS === 'ios' && iosPickerTarget != null ? (
						<View style={styles.pickerContainer}>
							<Pressable style={styles.pickerDone} onPress={() => setIosPickerTarget(null)}>
								<Text style={styles.pickerDoneText}>Готово</Text>
							</Pressable>
							<DateTimePicker
								value={pickerDateForTarget(iosPickerTarget)}
								mode={pickerModeForTarget(iosPickerTarget)}
								onChange={onIosPickerChange}
								display="spinner"
							/>
						</View>
					) : null}
				</View>

				<View style={styles.stickyFooter}>
					<View style={styles.footerRow}>
						{onDelete ? (
							<Pressable
								style={styles.deleteFooterButton}
								onPress={onDelete}
								accessibilityRole="button"
								accessibilityLabel="Удалить отрезок"
							>
								<Text style={styles.deleteFooterButtonText}>Удалить</Text>
							</Pressable>
						) : null}
						<Pressable
							style={[styles.saveButton, styles.saveButtonFlex]}
							onPress={handleSave}
							accessibilityRole="button"
						>
							<Text style={styles.saveButtonText}>Готово</Text>
						</Pressable>
					</View>
				</View>
			</SafeAreaView>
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
		paddingBottom: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
	},
	headerBack: {
		minWidth: 44,
		padding: 8,
	},
	headerTitle: {
		fontSize: 16,
		fontWeight: '600',
		color: '#111827',
	},
	headerSpacer: {
		minWidth: 44,
	},
	page: {
		padding: 16,
		paddingBottom: 24,
	},
	label: {
		marginTop: 12,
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
	dateTimeRow: {
		flexDirection: 'row',
		gap: 8,
	},
	dateButton: { flex: 3 },
	timeButton: { flex: 2 },
	pickerButton: {
		borderWidth: 1,
		borderColor: '#d1d5db',
		borderRadius: 8,
		paddingHorizontal: 12,
		paddingVertical: 12,
		backgroundColor: '#fff',
	},
	pickerButtonText: {
		fontSize: 16,
		color: '#111827',
		fontVariant: ['tabular-nums'],
	},
	errorText: {
		marginTop: 8,
		color: '#b91c1c',
		fontSize: 13,
	},
	pickerContainer: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: '#e5e7eb',
		paddingTop: 8,
		backgroundColor: '#fff',
	},
	pickerDone: {
		alignSelf: 'flex-end',
		paddingHorizontal: 12,
		paddingVertical: 8,
	},
	pickerDoneText: {
		fontSize: 16,
		fontWeight: '600',
		color: '#2563eb',
	},
	stickyFooter: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: '#e5e7eb',
		paddingHorizontal: 16,
		paddingTop: 10,
		paddingBottom: 24,
		backgroundColor: '#fff',
	},
	footerRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
	},
	deleteFooterButton: {
		borderWidth: 1,
		borderColor: '#fecaca',
		borderRadius: 10,
		paddingVertical: 14,
		paddingHorizontal: 16,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#fef2f2',
	},
	deleteFooterButtonText: {
		fontSize: 16,
		fontWeight: '600',
		color: '#b91c1c',
	},
	saveButton: {
		backgroundColor: '#111827',
		borderRadius: 10,
		paddingVertical: 14,
		alignItems: 'center',
	},
	saveButtonFlex: { flex: 1 },
	saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
