import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useNavigation } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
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
  activeTimerLiveSelect,
  cancelOpenInterval,
  startTimerOnTicket,
  stopTimer,
} from '$db/activeTimer';
import {
  addIntervalFromDraft,
  deleteInterval,
  listIntervalsForTicket,
  recomputeTicketAggregates,
  updateClosedInterval,
  type IntervalRow,
} from '$db/intervals';
import { findOrCreateTag, listActiveTags, type TagRow } from '$db/tags';
import {
  createTicket,
  getTicket,
  softDeleteTicket,
  updateTicketMeta,
} from '$db/tickets';
import {
  labelWithWeekday,
  parseAccountingDateLocal,
  toAccountingDate,
} from '$lib/dates.utils';
import {
  validateIntervalDraft,
  type IntervalValidationError,
} from '$lib/intervals.utils';
import { formatMinutes, parseMinutes } from '$lib/minutes.utils';
import {
  canCreateTagFromQuery,
  filterTagSuggestions,
  normalizeTagName,
} from '$lib/tags.utils';
import {
  isAccountedAbovePhysical,
  physicalMinutes,
  type TicketMode,
} from '$lib/tickets.utils';
import { formatElapsed, formatTimerStartClock } from '$lib/timer.utils';

type TicketFormProps = {
  ticketId?: string;
  onSaved: () => void;
  onDeleted?: () => void;
};

type PickerTarget = 'startDate' | 'startTime' | 'finishDate' | 'finishTime' | 'date';

const ERROR_LABELS: Record<IntervalValidationError, string> = {
  accounting_minutes_required: 'Укажите учтенное время больше нуля (например 1:30 или 90 мин)',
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

function mergeDateAndTime(datePart: Date, timePart: Date): Date {
  const merged = new Date(datePart);
  merged.setHours(timePart.getHours(), timePart.getMinutes(), 0, 0);
  return merged;
}

function intervalMode(interval: IntervalRow): TicketMode {
  return interval.start != null && interval.finish != null ? 'interval' : 'date';
}

function formatIntervalSummary(interval: IntervalRow): string {
  if (interval.start != null && interval.finish != null) {
    return `${formatDatePart(interval.start)} ${formatTimePart(interval.start)} → ${formatTimePart(interval.finish)} · ${formatMinutes(interval.accountingMinutes)}`;
  }
  if (interval.start != null && interval.finish == null) {
    return `Идёт с ${formatTimerStartClock(interval.start)}`;
  }
  return `${interval.accountingDate} · ${formatMinutes(interval.accountingMinutes)}`;
}

export function TicketForm({ ticketId, onSaved, onDeleted }: TicketFormProps) {
  const existing = ticketId ? getTicket(ticketId) : null;
  const initialIntervals = ticketId ? listIntervalsForTicket(ticketId) : [];
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const carouselRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const tagFieldFocusedRef = useRef(false);

  const { data: timerRows } = useLiveQuery(activeTimerLiveSelect());
  const activeTimer = timerRows?.[0] ?? null;
  const isThisTicketRunning = Boolean(ticketId && activeTimer?.ticketId === ticketId);
  const anotherTimerRunning = Boolean(activeTimer && activeTimer.ticketId !== ticketId);

  const [intervals, setIntervals] = useState<IntervalRow[]>(initialIntervals);
  const editableInterval = useMemo(() => {
    if (intervals.length !== 1) {
      return null;
    }
    const only = intervals[0]!;
    if (only.start != null && only.finish == null) {
      return null;
    }
    return only;
  }, [intervals]);

  const [mode, setMode] = useState<TicketMode>(() =>
    editableInterval ? intervalMode(editableInterval) : 'date',
  );
  const [carouselWidth, setCarouselWidth] = useState(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [start, setStart] = useState<number | null>(() => editableInterval?.start ?? null);
  const [finish, setFinish] = useState<number | null>(() => editableInterval?.finish ?? null);
  const [accountingDate, setAccountingDate] = useState(
    () => editableInterval?.accountingDate ?? existing?.accountingDate ?? toAccountingDate(new Date()),
  );
  const [minutesText, setMinutesText] = useState(() =>
    editableInterval ? formatMinutes(editableInterval.accountingMinutes) : '',
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    () => existing?.tags.map((tag) => tag.id) ?? [],
  );
  const [availableTags, setAvailableTags] = useState<TagRow[]>(() => listActiveTags());
  const [tagQuery, setTagQuery] = useState('');
  const [tagFieldFocused, setTagFieldFocused] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [iosPickerTarget, setIosPickerTarget] = useState<PickerTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isThisTicketRunning || activeTimer == null) {
      return;
    }
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isThisTicketRunning, activeTimer]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      if (tagFieldFocusedRef.current) {
        setTimeout(() => {
          scrollRef.current?.scrollToEnd({ animated: true });
        }, 60);
      }
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => setMenuOpen(true)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Действия"
          style={styles.headerMenuButton}
        >
          <Ionicons name="menu" size={24} color="#111827" />
        </Pressable>
      ),
    });
  }, [navigation]);

  const parsedMinutes = useMemo(() => parseMinutes(minutesText), [minutesText]);
  const physical = physicalMinutes(start, finish);
  const showPhysicalWarning =
    parsedMinutes != null && isAccountedAbovePhysical(parsedMinutes, physical);
  const showPhysicalFillButton = physical != null && parsedMinutes !== physical;

  const selectedTags = useMemo(
    () => availableTags.filter((tag) => selectedTagIds.includes(tag.id)),
    [availableTags, selectedTagIds],
  );

  const suggestions = useMemo(
    () => filterTagSuggestions(availableTags, tagQuery, selectedTagIds).slice(0, 8),
    [availableTags, tagQuery, selectedTagIds],
  );

  const showCreateOption = canCreateTagFromQuery(tagQuery, availableTags);
  const showSuggestions = tagFieldFocused && tagQuery.trim().length > 0;

  const accountingWeekdayDate = parseAccountingDateLocal(accountingDate);
  const startDate = start != null ? new Date(start) : new Date(defaultStart());
  const finishDate = finish != null ? new Date(finish) : new Date(defaultFinish(startDate.getTime()));

  const showEntryEditor = !ticketId || editableInterval != null || intervals.length === 0;
  const showIntervalsList = Boolean(ticketId) && intervals.length > 0;
  const showAddAnother = Boolean(ticketId) && intervals.length > 1;

  function refreshIntervals() {
    if (!ticketId) {
      return;
    }
    const next = listIntervalsForTicket(ticketId);
    setIntervals(next);
    if (next.length === 1) {
      const only = next[0]!;
      if (!(only.start != null && only.finish == null)) {
        setMode(intervalMode(only));
        setStart(only.start);
        setFinish(only.finish);
        setAccountingDate(only.accountingDate);
        setMinutesText(formatMinutes(only.accountingMinutes));
      }
    }
  }

  function switchMode(next: TicketMode) {
    if (next === mode) {
      return;
    }
    setMode(next);
    setErrors([]);
    if (next === 'date') {
      setStart(null);
      setFinish(null);
      if (!accountingDate) {
        setAccountingDate(toAccountingDate(new Date()));
      }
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
    if (width <= 0 || width === carouselWidth) {
      return;
    }
    setCarouselWidth(width);
  }

  function onCarouselMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (carouselWidth <= 0) {
      return;
    }
    const pageIndex = Math.round(event.nativeEvent.contentOffset.x / carouselWidth);
    switchMode(pageIndex === 1 ? 'interval' : 'date');
  }

  function refreshTags() {
    setAvailableTags(listActiveTags());
  }

  function selectTag(tag: TagRow) {
    setSelectedTagIds((current) => (current.includes(tag.id) ? current : [...current, tag.id]));
    setTagQuery('');
  }

  function removeTag(tagId: string) {
    setSelectedTagIds((current) => current.filter((id) => id !== tagId));
  }

  function createTagFromQuery() {
    try {
      const tag = findOrCreateTag(tagQuery);
      refreshTags();
      selectTag(tag);
    } catch {
      Alert.alert('Тег', 'Введите название тега');
    }
  }

  function applyPickerValue(target: PickerTarget, selected: Date) {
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
    if (Platform.OS === 'android') {
      const pickerMode = pickerModeForTarget(target);
      DateTimePickerAndroid.open({
        value: pickerDateForTarget(target),
        mode: pickerMode,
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

  function buildIntervalDraft() {
    return {
      mode,
      start: mode === 'interval' ? start : null,
      finish: mode === 'interval' ? finish : null,
      accountingMinutes: parsedMinutes,
      accountingDate: mode === 'date' ? accountingDate : null,
    };
  }

  function handleSave() {
    setMenuOpen(false);

    if (!ticketId) {
      const draft = buildIntervalDraft();
      const validationErrors = validateIntervalDraft(draft);
      if (validationErrors.length > 0) {
        setErrors(validationErrors.map((code) => ERROR_LABELS[code]));
        return;
      }
      setSaving(true);
      try {
        createTicket({
          ...draft,
          title,
          description,
          tagIds: selectedTagIds,
        });
        onSaved();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Не удалось сохранить тикет';
        Alert.alert('Ошибка', message);
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      updateTicketMeta(ticketId, { title, description, tagIds: selectedTagIds });

      if (editableInterval) {
        const draft = buildIntervalDraft();
        const validationErrors = validateIntervalDraft(draft);
        if (validationErrors.length > 0) {
          setErrors(validationErrors.map((code) => ERROR_LABELS[code]));
          setSaving(false);
          return;
        }
        updateClosedInterval(editableInterval.id, draft);
      }

      refreshIntervals();
      onSaved();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось сохранить тикет';
      Alert.alert('Ошибка', message);
    } finally {
      setSaving(false);
    }
  }

  function handleAddInterval() {
    if (!ticketId) {
      return;
    }
    const draft = buildIntervalDraft();
    const validationErrors = validateIntervalDraft(draft);
    if (validationErrors.length > 0) {
      setErrors(validationErrors.map((code) => ERROR_LABELS[code]));
      return;
    }
    try {
      addIntervalFromDraft(ticketId, draft);
      setMinutesText('');
      setStart(null);
      setFinish(null);
      setMode('date');
      setAccountingDate(toAccountingDate(new Date()));
      setErrors([]);
      refreshIntervals();
      Alert.alert('Отрезок', 'Добавлен');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось добавить отрезок';
      Alert.alert('Ошибка', message);
    }
  }

  function handleDelete() {
    if (!ticketId) {
      return;
    }
    setMenuOpen(false);
    Alert.alert('Удалить тикет?', 'Тикет будет скрыт из списка (мягкое удаление).', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          softDeleteTicket(ticketId);
          onDeleted?.();
        },
      },
    ]);
  }

  function handleTimerToggle() {
    if (!ticketId) {
      return;
    }
    try {
      if (isThisTicketRunning) {
        stopTimer();
      } else {
        startTimerOnTicket(ticketId);
      }
      refreshIntervals();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ошибка таймера';
      Alert.alert('Таймер', message);
    }
  }

  function handleCancelOpenInterval() {
    Alert.alert('Отменить текущий отрезок?', 'Время этого запуска не будет сохранено.', [
      { text: 'Нет', style: 'cancel' },
      {
        text: 'Отменить',
        style: 'destructive',
        onPress: () => {
          cancelOpenInterval();
          if (ticketId) {
            refreshIntervals();
            recomputeTicketAggregates(ticketId);
          }
        },
      },
    ]);
  }

  function handleDeleteInterval(interval: IntervalRow) {
    if (interval.start != null && interval.finish == null) {
      handleCancelOpenInterval();
      return;
    }
    Alert.alert('Удалить отрезок?', formatIntervalSummary(interval), [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          deleteInterval(interval.id);
          if (ticketId) {
            recomputeTicketAggregates(ticketId);
            refreshIntervals();
          }
        },
      },
    ]);
  }

  if (ticketId && !existing) {
    return (
      <View style={styles.missing}>
        <Text style={styles.missingText}>Тикет не найден</Text>
      </View>
    );
  }

  const stickyBottomPad = Math.max(insets.bottom, 8);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <View style={styles.flex}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: 24 + keyboardHeight }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
        >
          {ticketId ? (
            <View style={styles.timerRow}>
              <Pressable
                style={[
                  styles.timerButton,
                  anotherTimerRunning && !isThisTicketRunning && styles.timerButtonDisabled,
                ]}
                onPress={handleTimerToggle}
                disabled={anotherTimerRunning && !isThisTicketRunning}
                accessibilityRole="button"
                accessibilityLabel={isThisTicketRunning ? 'Остановить таймер' : 'Запустить таймер'}
              >
                <Ionicons
                  name={isThisTicketRunning ? 'pause' : 'play'}
                  size={20}
                  color="#fff"
                />
                <Text style={styles.timerButtonText}>
                  {isThisTicketRunning
                    ? `Стоп ${formatElapsed(activeTimer!.startedAt, nowMs)}`
                    : anotherTimerRunning
                      ? 'Другой таймер активен'
                      : 'Старт таймера'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          <Text style={styles.label}>Заголовок</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Необязательно"
          />

          <Text style={styles.label}>Описание</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={description}
            onChangeText={setDescription}
            placeholder="Необязательно"
            multiline
          />

          {showIntervalsList ? (
            <View style={styles.intervalsSection}>
              <Text style={styles.label}>Отрезки</Text>
              {intervals.map((interval) => {
                const open = interval.start != null && interval.finish == null;
                return (
                  <Pressable
                    key={interval.id}
                    style={[styles.intervalRow, open && styles.intervalRowOpen]}
                    onLongPress={() => handleDeleteInterval(interval)}
                  >
                    <Text style={styles.intervalText}>{formatIntervalSummary(interval)}</Text>
                  </Pressable>
                );
              })}
              <Text style={styles.hint}>Долгое нажатие — удалить отрезок</Text>
            </View>
          ) : null}

          {(showEntryEditor || showAddAnother) && (
            <>
              <Text style={styles.label}>
                {!ticketId ? 'Время' : editableInterval ? 'Отрезок' : 'Новый отрезок'}
              </Text>
              <View style={styles.carouselSection} onLayout={onCarouselLayout}>
                {carouselWidth > 0 ? (
                  <ScrollView
                    ref={carouselRef}
                    key={`carousel-${carouselWidth}-${ticketId ?? 'new'}-${mode}`}
                    horizontal
                    pagingEnabled
                    nestedScrollEnabled
                    showsHorizontalScrollIndicator={false}
                    onMomentumScrollEnd={onCarouselMomentumEnd}
                    keyboardShouldPersistTaps="handled"
                    decelerationRate="fast"
                    snapToInterval={carouselWidth}
                    snapToAlignment="start"
                    disableIntervalMomentum
                    contentOffset={{
                      x: mode === 'interval' ? carouselWidth : 0,
                      y: 0,
                    }}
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
                        >
                          <Text style={styles.pickerButtonText}>
                            {start != null ? formatDatePart(start) : 'Дата'}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[styles.pickerButton, styles.timeButton]}
                          onPress={() => openPicker('startTime')}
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
                        >
                          <Text style={styles.pickerButtonText}>
                            {finish != null ? formatDatePart(finish) : 'Дата'}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[styles.pickerButton, styles.timeButton]}
                          onPress={() => openPicker('finishTime')}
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

              <Text style={styles.label}>Учтенное время</Text>
              <View style={styles.inputJoin}>
                <TextInput
                  style={[
                    styles.input,
                    styles.inputJoinField,
                    !showPhysicalFillButton ? styles.inputJoinFieldSolo : null,
                  ]}
                  value={minutesText}
                  onChangeText={setMinutesText}
                  placeholder="90, 1:30, 95 минут, 1 час - 15 мин"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {showPhysicalFillButton && physical != null ? (
                  <Pressable
                    style={styles.inputJoinButton}
                    onPress={() => setMinutesText(formatMinutes(physical))}
                    accessibilityRole="button"
                    accessibilityLabel={`Подставить ${formatMinutes(physical)}`}
                  >
                    <Text style={styles.inputJoinButtonText}>{formatMinutes(physical)}</Text>
                  </Pressable>
                ) : null}
              </View>
              {showPhysicalWarning ? (
                <Text style={styles.warning}>
                  Учтенное время больше физического интервала. Можно сохранить.
                </Text>
              ) : null}

              {showAddAnother ? (
                <Pressable style={styles.addIntervalButton} onPress={handleAddInterval}>
                  <Text style={styles.addIntervalButtonText}>Добавить отрезок</Text>
                </Pressable>
              ) : null}
            </>
          )}

          <Text style={styles.label}>Теги</Text>
          <TextInput
            style={styles.input}
            value={tagQuery}
            onChangeText={setTagQuery}
            placeholder="Найти или создать тег"
            autoCapitalize="none"
            autoCorrect={false}
            onFocus={() => {
              tagFieldFocusedRef.current = true;
              setTagFieldFocused(true);
              setTimeout(() => {
                scrollRef.current?.scrollToEnd({ animated: true });
              }, 120);
            }}
            onBlur={() => {
              tagFieldFocusedRef.current = false;
              setTimeout(() => setTagFieldFocused(false), 150);
            }}
            onSubmitEditing={() => {
              if (showCreateOption) {
                createTagFromQuery();
              } else if (suggestions[0]) {
                selectTag(suggestions[0]);
              }
            }}
            returnKeyType="done"
          />
          {showSuggestions ? (
            <View style={styles.suggestions}>
              {suggestions.map((tag) => (
                <Pressable key={tag.id} style={styles.suggestionRow} onPress={() => selectTag(tag)}>
                  <Text style={styles.suggestionText}>{tag.name}</Text>
                </Pressable>
              ))}
              {showCreateOption ? (
                <Pressable style={styles.suggestionRow} onPress={createTagFromQuery}>
                  <Text style={styles.suggestionCreate}>
                    Создать «{normalizeTagName(tagQuery)}»
                  </Text>
                </Pressable>
              ) : null}
              {suggestions.length === 0 && !showCreateOption ? (
                <Text style={styles.suggestionEmpty}>Нет подходящих тегов</Text>
              ) : null}
            </View>
          ) : null}
          {selectedTags.length > 0 ? (
            <View style={styles.tagsWrap}>
              {selectedTags.map((tag) => (
                <Pressable
                  key={tag.id}
                  onPress={() => removeTag(tag.id)}
                  style={[styles.tagChip, styles.tagChipSelected]}
                >
                  <Text style={[styles.tagChipText, styles.tagChipTextSelected]}>
                    {tag.name} ×
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {errors.length > 0 ? (
            <View style={styles.errors}>
              {errors.map((error) => (
                <Text key={error} style={styles.errorText}>
                  {error}
                </Text>
              ))}
            </View>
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

        <View style={[styles.stickyFooter, { paddingBottom: stickyBottomPad }]}>
          <Pressable
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={handleSave}
            disabled={saving}
          >
            <Text style={styles.saveButtonText}>{saving ? 'Сохранение…' : 'Сохранить'}</Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={styles.menuBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
          <View style={styles.menuSheet}>
            <Pressable style={styles.menuItem} onPress={handleSave} disabled={saving}>
              <Text style={styles.menuItemText}>{saving ? 'Сохранение…' : 'Сохранить'}</Text>
            </Pressable>
            {isThisTicketRunning ? (
              <Pressable style={styles.menuItem} onPress={handleCancelOpenInterval}>
                <Text style={styles.menuItemDanger}>Отменить текущий отрезок</Text>
              </Pressable>
            ) : null}
            {ticketId ? (
              <Pressable style={styles.menuItem} onPress={handleDelete}>
                <Text style={styles.menuItemDanger}>Удалить</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.menuItem} onPress={() => setMenuOpen(false)}>
              <Text style={styles.menuItemMuted}>Отмена</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    padding: 16,
    backgroundColor: '#fff',
  },
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  missingText: {
    fontSize: 16,
    color: '#6b7280',
  },
  headerMenuButton: {
    marginRight: 12,
    padding: 4,
  },
  timerRow: {
    marginBottom: 8,
  },
  timerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 12,
  },
  timerButtonDisabled: {
    backgroundColor: '#93c5fd',
  },
  timerButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  label: {
    marginTop: 12,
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
    width: '100%',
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
  multiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  intervalsSection: {
    marginTop: 8,
  },
  intervalRow: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    backgroundColor: '#f9fafb',
  },
  intervalRowOpen: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
  },
  intervalText: {
    fontSize: 14,
    color: '#111827',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 4,
  },
  carouselSection: {
    marginTop: 4,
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
  dateButton: {
    flex: 3,
  },
  timeButton: {
    flex: 2,
  },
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
  addIntervalButton: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  addIntervalButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  tagChip: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#fff',
  },
  tagChipSelected: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  tagChipText: {
    fontSize: 14,
    color: '#374151',
  },
  tagChipTextSelected: {
    color: '#fff',
  },
  suggestions: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    overflow: 'hidden',
  },
  suggestionRow: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
    backgroundColor: '#fff',
  },
  suggestionText: {
    fontSize: 15,
    color: '#111827',
  },
  suggestionCreate: {
    fontSize: 15,
    color: '#2563eb',
    fontWeight: '500',
  },
  suggestionEmpty: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: '#6b7280',
  },
  errors: {
    marginTop: 16,
    gap: 4,
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 13,
  },
  stickyFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e5e7eb',
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: '#fff',
  },
  saveButton: {
    backgroundColor: '#111827',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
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
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  menuSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
    overflow: 'hidden',
    zIndex: 1,
  },
  menuItem: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  menuItemText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  menuItemDanger: {
    fontSize: 16,
    fontWeight: '600',
    color: '#b91c1c',
  },
  menuItemMuted: {
    fontSize: 16,
    color: '#6b7280',
  },
});
