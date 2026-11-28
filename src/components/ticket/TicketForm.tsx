import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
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

import { cancelTimer, completeTimerTicket } from '$db/activeTimer';
import { findOrCreateTag, listActiveTags, type TagRow } from '$db/tags';
import {
  createTicket,
  getTicket,
  softDeleteTicket,
  updateDraftTicket,
  updateTicket,
  type TicketWithTags,
} from '$db/tickets';
import {
  labelWithWeekday,
  parseAccountingDateLocal,
  toAccountingDate,
} from '$lib/dates.utils';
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
  validateTicketDraft,
  type TicketValidationError,
} from '$lib/tickets.utils';

export type TicketFormVariant = 'default' | 'timer-draft' | 'timer-stop';

type TicketFormProps = {
  ticketId?: string;
  /** `timer-draft` — правка черновика на ходу; `timer-stop` — экран остановки. */
  variant?: TicketFormVariant;
  /** Для `timer-stop`: момент финиша (по умолчанию сейчас). */
  initialFinish?: number;
  onSaved: () => void;
  onDeleted?: () => void;
  onCancelled?: () => void;
};

type PickerTarget = 'startDate' | 'startTime' | 'finishDate' | 'finishTime' | 'date';

const ERROR_LABELS: Record<TicketValidationError, string> = {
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

function ticketToMode(ticket: TicketWithTags): TicketMode {
  return ticket.start != null && ticket.finish != null ? 'interval' : 'date';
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

export function TicketForm({
  ticketId,
  variant = 'default',
  initialFinish,
  onSaved,
  onDeleted,
  onCancelled,
}: TicketFormProps) {
  const existing = ticketId ? getTicket(ticketId) : null;
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const carouselRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const tagFieldFocusedRef = useRef(false);
  const isTimerDraft = variant === 'timer-draft';
  const isTimerStop = variant === 'timer-stop';
  const isTimerFlow = isTimerDraft || isTimerStop;

  const [mode, setMode] = useState<TicketMode>(() => {
    if (isTimerFlow) {
      return 'interval';
    }
    return existing ? ticketToMode(existing) : 'date';
  });
  const [carouselWidth, setCarouselWidth] = useState(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [start, setStart] = useState<number | null>(() => existing?.start ?? null);
  const [finish, setFinish] = useState<number | null>(() => {
    if (isTimerStop) {
      return initialFinish ?? Date.now();
    }
    if (isTimerDraft) {
      return null;
    }
    return existing?.finish ?? null;
  });
  const [accountingDate, setAccountingDate] = useState(
    () => existing?.accountingDate ?? toAccountingDate(new Date()),
  );
  const [minutesText, setMinutesText] = useState(() => {
    if (isTimerDraft) {
      return '';
    }
    if (isTimerStop) {
      const finishMs = initialFinish ?? Date.now();
      const startMs = existing?.start ?? finishMs;
      const phys = physicalMinutes(startMs, finishMs);
      return phys != null ? formatMinutes(phys) : '';
    }
    return existing ? formatMinutes(existing.accountingMinutes) : '';
  });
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
  // Подсказки только при вводе: иначе на фокусе сыпятся первые 8 тегов по алфавиту.
  const showSuggestions = tagFieldFocused && tagQuery.trim().length > 0;

  const accountingWeekdayDate = parseAccountingDateLocal(accountingDate);
  const startDate = start != null ? new Date(start) : new Date(defaultStart());
  const finishDate = finish != null ? new Date(finish) : new Date(defaultFinish(startDate.getTime()));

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

  function handleSave() {
    setMenuOpen(false);

    if (isTimerDraft) {
      if (!ticketId) {
        return;
      }
      setSaving(true);
      try {
        updateDraftTicket(ticketId, {
          title,
          description,
          tagIds: selectedTagIds,
        });
        onSaved();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Не удалось сохранить черновик';
        Alert.alert('Ошибка', message);
      } finally {
        setSaving(false);
      }
      return;
    }

    const draft = {
      mode,
      title,
      description,
      accountingMinutes: parsedMinutes,
      accountingDate: mode === 'date' ? accountingDate : null,
      start: mode === 'interval' ? start : null,
      finish: mode === 'interval' ? finish : null,
      tagIds: selectedTagIds,
    };

    const validationErrors = validateTicketDraft(draft);
    if (validationErrors.length > 0) {
      setErrors(validationErrors.map((code) => ERROR_LABELS[code]));
      return;
    }

    setSaving(true);
    try {
      if (isTimerStop) {
        if (!ticketId) {
          throw new Error('Нет черновика таймера');
        }
        completeTimerTicket(ticketId, draft);
      } else if (ticketId) {
        updateTicket(ticketId, draft);
      } else {
        createTicket(draft);
      }
      onSaved();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось сохранить тикет';
      Alert.alert('Ошибка', message);
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!ticketId || isTimerFlow) {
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

  function handleCancelTimer() {
    setMenuOpen(false);
    Alert.alert('Отменить таймер?', 'Черновик тикета будет удалён.', [
      { text: 'Нет', style: 'cancel' },
      {
        text: 'Отменить таймер',
        style: 'destructive',
        onPress: () => {
          cancelTimer();
          onCancelled?.();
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

          {isTimerDraft ? (
            <View style={styles.timerMeta}>
              <Text style={styles.subLabel}>{labelWithWeekday('Старт', startDate)}</Text>
              <View style={styles.readOnlyBox}>
                <Text style={styles.pickerButtonText}>
                  {start != null
                    ? `${formatDatePart(start)} ${formatTimePart(start)}`
                    : '—'}
                </Text>
              </View>
              <Text style={styles.hint}>
                Учтённое время заполнится при остановке. Старт можно изменить на баннере списка.
              </Text>
            </View>
          ) : isTimerStop ? (
            <View style={styles.timerMeta}>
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
          ) : (
            <View style={styles.carouselSection} onLayout={onCarouselLayout}>
              {carouselWidth > 0 ? (
                <ScrollView
                  ref={carouselRef}
                  key={`carousel-${carouselWidth}-${ticketId ?? 'new'}-${existing ? ticketToMode(existing) : 'date'}`}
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
                    x: (existing ? ticketToMode(existing) : 'date') === 'interval' ? carouselWidth : 0,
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
          )}

          {!isTimerDraft ? (
            <>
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
            </>
          ) : null}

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
            <Text style={styles.saveButtonText}>
              {saving
                ? 'Сохранение…'
                : isTimerStop
                  ? 'Сохранить тикет'
                  : isTimerDraft
                    ? 'Сохранить черновик'
                    : 'Сохранить'}
            </Text>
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
              <Text style={styles.menuItemText}>
                {saving
                  ? 'Сохранение…'
                  : isTimerStop
                    ? 'Сохранить тикет'
                    : isTimerDraft
                      ? 'Сохранить черновик'
                      : 'Сохранить'}
              </Text>
            </Pressable>
            {isTimerDraft ? (
              <Pressable style={styles.menuItem} onPress={handleCancelTimer}>
                <Text style={styles.menuItemDanger}>Отменить таймер</Text>
              </Pressable>
            ) : null}
            {ticketId && !isTimerFlow ? (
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
  timerMeta: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 14,
    backgroundColor: '#f9fafb',
  },
  readOnlyBox: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#fff',
  },
  hint: {
    marginTop: 10,
    fontSize: 13,
    color: '#6b7280',
    lineHeight: 18,
  },
  carouselSection: {
    marginTop: 16,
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
