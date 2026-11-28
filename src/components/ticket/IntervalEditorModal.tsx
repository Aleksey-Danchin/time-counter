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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  labelWithWeekday,
  parseAccountingDateLocal,
  toAccountingDate,
} from '$lib/dates.utils';
import {
  validateIntervalDraft,
  type IntervalDraft,
  type IntervalValidationError,
} from '$lib/intervals.utils';
import { formatMinutes, parseMinutes } from '$lib/minutes.utils';
import {
  isAccountedAbovePhysical,
  physicalMinutes,
  type TicketMode,
} from '$lib/tickets.utils';

export type IntervalEditorValue = IntervalDraft & { id?: string };

type IntervalEditorModalProps = {
  visible: boolean;
  initial?: IntervalEditorValue | null;
  /** Открытый (бегущий) отрезок — только просмотр границ + эффективное время. */
  readOnlyBounds?: boolean;
  onClose: () => void;
  onSave: (draft: IntervalEditorValue) => void;
  onDelete?: () => void;
};

type PickerTarget = 'startDate' | 'startTime' | 'finishDate' | 'finishTime' | 'date';

const ERROR_LABELS: Record<IntervalValidationError, string> = {
  accounting_minutes_required: 'Укажите эффективное время больше нуля (например 1:30 или 90 мин)',
  finish_after_start: 'Финиш должен быть позже старта',
  interval_fields_required: 'Укажите старт и финиш',
  accounting_date_required: 'Укажите дату учета',
  accounting_date_invalid: 'Дата учета должна быть в формате ГГГГ-ММ-ДД',
};

function defaultStart(): number {
  const date = new Date();
  date.setSeconds(0, 0);
  date.setMinutes(0);
  return date.getTime();
}

function defaultFinish(start: number): number {
  return start + 60 * 60 * 1000;
}

function formatDatePart(ms: number): string {
  const date = new Date(ms);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTimePart(ms: number): string {
  const date = new Date(ms);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function mergeDateAndTime(datePart: Date, timePart: Date): Date {
  const merged = new Date(datePart);
  merged.setHours(timePart.getHours(), timePart.getMinutes(), 0, 0);
  return merged;
}

function fillMinutesIfEmpty(
  currentText: string,
  startMs: number,
  finishMs: number,
  setMinutesText: (value: string) => void,
) {
  if (currentText.trim().length > 0) {
    return;
  }
  const nextPhysical = physicalMinutes(startMs, finishMs);
  if (nextPhysical != null) {
    setMinutesText(formatMinutes(nextPhysical));
  }
}

/** Модалка создания/редактирования отрезка (режимы дата / интервал). */
export function IntervalEditorModal({
  visible,
  initial,
  readOnlyBounds = false,
  onClose,
  onSave,
  onDelete,
}: IntervalEditorModalProps) {
  const insets = useSafeAreaInsets();
  const carouselRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [carouselWidth, setCarouselWidth] = useState(0);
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
  const physical = physicalMinutes(start, finish);
  const showPhysicalWarning =
    parsedMinutes != null && isAccountedAbovePhysical(parsedMinutes, physical);
  const showPhysicalFillButton = physical != null && parsedMinutes !== physical;

  const accountingWeekdayDate = parseAccountingDateLocal(accountingDate);
  const startDate = start != null ? new Date(start) : new Date(defaultStart());
  const finishDate = finish != null ? new Date(finish) : new Date(defaultFinish(startDate.getTime()));

  function switchMode(next: TicketMode) {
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
    const nextStart = start ?? defaultStart();
    const nextFinish = finish && finish > nextStart ? finish : defaultFinish(nextStart);
    setStart(nextStart);
    setFinish(nextFinish);
    fillMinutesIfEmpty(minutesText, nextStart, nextFinish, setMinutesText);
  }

  function onCarouselLayout(event: LayoutChangeEvent) {
    const width = Math.round(event.nativeEvent.layout.width);
    if (width > 0 && width !== carouselWidth) {
      setCarouselWidth(width);
    }
  }

  function onCarouselMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (carouselWidth <= 0 || readOnlyBounds) {
      return;
    }
    const pageIndex = Math.round(event.nativeEvent.contentOffset.x / carouselWidth);
    switchMode(pageIndex === 1 ? 'interval' : 'date');
  }

  function applyPickerValue(target: PickerTarget, selected: Date) {
    if (readOnlyBounds && target !== 'date') {
      return;
    }
    if (target === 'date') {
      setAccountingDate(toAccountingDate(selected));
      return;
    }
    if (target === 'startDate' || target === 'startTime') {
      const base = new Date(start ?? defaultStart());
      const nextStartDate =
        target === 'startDate' ? mergeDateAndTime(selected, base) : mergeDateAndTime(base, selected);
      const nextStart = nextStartDate.getTime();
      const nextFinish = finish != null && finish > nextStart ? finish : defaultFinish(nextStart);
      setStart(nextStart);
      setFinish(nextFinish);
      fillMinutesIfEmpty(minutesText, nextStart, nextFinish, setMinutesText);
      return;
    }
    const baseFinish = new Date(finish ?? defaultFinish(start ?? defaultStart()));
    const nextFinishDate =
      target === 'finishDate'
        ? mergeDateAndTime(selected, baseFinish)
        : mergeDateAndTime(baseFinish, selected);
    const nextFinish = nextFinishDate.getTime();
    setFinish(nextFinish);
    if (start != null) {
      fillMinutesIfEmpty(minutesText, start, nextFinish, setMinutesText);
    }
  }

  function pickerDateForTarget(target: PickerTarget): Date {
    if (target === 'date') {
      return parseAccountingDateLocal(accountingDate);
    }
    if (target === 'startDate' || target === 'startTime') {
      return new Date(start ?? defaultStart());
    }
    return new Date(finish ?? defaultFinish(start ?? defaultStart()));
  }

  function pickerModeForTarget(target: PickerTarget): 'date' | 'time' {
    return target === 'startTime' || target === 'finishTime' ? 'time' : 'date';
  }

  function openPicker(target: PickerTarget) {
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
  }

  function onIosPickerChange(event: DateTimePickerEvent, selected?: Date) {
    if (event.type === 'dismissed' || !selected || iosPickerTarget == null) {
      return;
    }
    applyPickerValue(iosPickerTarget, selected);
  }

  function handleSave() {
    const draft: IntervalEditorValue = {
      id: initial?.id,
      mode,
      start: mode === 'interval' ? start : null,
      finish: mode === 'interval' ? finish : null,
      accountingMinutes: parsedMinutes,
      accountingDate: mode === 'date' ? accountingDate : null,
    };
    const validationErrors = validateIntervalDraft(draft);
    if (validationErrors.length > 0) {
      setErrors(validationErrors.map((code) => ERROR_LABELS[code]));
      return;
    }
    onSave(draft);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={styles.headerAction}>Отмена</Text>
          </Pressable>
          <Text style={styles.headerTitle}>{initial?.id ? 'Отрезок' : 'Новый отрезок'}</Text>
          <Pressable onPress={handleSave} hitSlop={8}>
            <Text style={styles.headerActionStrong}>Готово</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.carouselSection} onLayout={onCarouselLayout}>
            {carouselWidth > 0 ? (
              <ScrollView
                ref={carouselRef}
                key={`iv-${carouselWidth}-${mode}-${readOnlyBounds}`}
                horizontal
                pagingEnabled
                nestedScrollEnabled
                scrollEnabled={!readOnlyBounds}
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={onCarouselMomentumEnd}
                keyboardShouldPersistTaps="handled"
                decelerationRate="fast"
                snapToInterval={carouselWidth}
                snapToAlignment="start"
                disableIntervalMomentum
                contentOffset={{ x: mode === 'interval' ? carouselWidth : 0, y: 0 }}
              >
                <View style={[styles.carouselPage, { width: carouselWidth }]}>
                  <Text style={styles.subLabel}>
                    {labelWithWeekday('Дата учета', accountingWeekdayDate)}
                  </Text>
                  <Pressable style={styles.pickerButton} onPress={() => openPicker('date')}>
                    <Text style={styles.pickerButtonText}>{accountingDate}</Text>
                  </Pressable>
                </View>

                <View style={[styles.carouselPage, { width: carouselWidth }]}>
                  <Text style={styles.subLabel}>{labelWithWeekday('Старт', startDate)}</Text>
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

                  <Text style={styles.subLabel}>{labelWithWeekday('Финиш', finishDate)}</Text>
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
                </View>
              </ScrollView>
            ) : (
              <View style={styles.carouselPlaceholder} />
            )}
          </View>

          <Text style={styles.label}>Эффективное время</Text>
          <View style={styles.inputJoin}>
            <TextInput
              style={[
                styles.input,
                styles.inputJoinField,
                !showPhysicalFillButton ? styles.inputJoinFieldSolo : null,
              ]}
              value={minutesText}
              onChangeText={setMinutesText}
              placeholder="90, 1:30, 95 минут"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {showPhysicalFillButton && physical != null ? (
              <Pressable
                style={styles.inputJoinButton}
                onPress={() => setMinutesText(formatMinutes(physical))}
              >
                <Text style={styles.inputJoinButtonText}>{formatMinutes(physical)}</Text>
              </Pressable>
            ) : null}
          </View>
          {showPhysicalWarning ? (
            <Text style={styles.warning}>
              Эффективное время больше физического интервала. Можно сохранить.
            </Text>
          ) : null}

          {errors.map((error) => (
            <Text key={error} style={styles.errorText}>
              {error}
            </Text>
          ))}

          {onDelete && initial?.id ? (
            <Pressable style={styles.deleteButton} onPress={onDelete}>
              <Text style={styles.deleteButtonText}>Удалить отрезок</Text>
            </Pressable>
          ) : null}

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
        </ScrollView>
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
  content: {
    padding: 16,
  },
  label: {
    marginTop: 16,
    marginBottom: 6,
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  subLabel: {
    marginTop: 8,
    marginBottom: 6,
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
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
  inputJoin: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  inputJoinField: {
    flex: 1,
    minWidth: 0,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
  },
  inputJoinFieldSolo: {
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
  },
  inputJoinButton: {
    borderWidth: 1,
    borderLeftWidth: 0,
    borderColor: '#d1d5db',
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
  },
  inputJoinButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    fontVariant: ['tabular-nums'],
  },
  carouselSection: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#f9fafb',
  },
  carouselPage: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 14,
  },
  carouselPlaceholder: {
    height: 88,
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
  warning: {
    marginTop: 8,
    fontSize: 13,
    color: '#b45309',
  },
  errorText: {
    marginTop: 8,
    color: '#b91c1c',
    fontSize: 13,
  },
  deleteButton: {
    marginTop: 24,
    paddingVertical: 14,
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#b91c1c',
  },
  pickerContainer: {
    marginTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e5e7eb',
    paddingTop: 8,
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
});
