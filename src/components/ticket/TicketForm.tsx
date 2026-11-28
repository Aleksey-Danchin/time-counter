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
  IntervalEditorModal,
  type IntervalEditorValue,
} from '$components/ticket/IntervalEditorModal';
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
  patchIntervalMinutes,
  recomputeTicketAggregates,
  updateClosedInterval,
  type IntervalRow,
} from '$db/intervals';
import { findOrCreateTag, listActiveTags, type TagRow } from '$db/tags';
import {
  createTicketWithIntervals,
  getTicket,
  softDeleteTicket,
  updateTicketMeta,
} from '$db/tickets';
import { toAccountingDate } from '$lib/dates.utils';
import { sumIntervalDurations, type IntervalDraft } from '$lib/intervals.utils';
import { formatMinutes, parseMinutes } from '$lib/minutes.utils';
import {
  canCreateTagFromQuery,
  filterTagSuggestions,
  normalizeTagName,
} from '$lib/tags.utils';
import { formatElapsed, formatTimerStartClock } from '$lib/timer.utils';

type TicketFormProps = {
  ticketId?: string;
  onSaved: () => void;
  onDeleted?: () => void;
};

function formatIntervalSummary(interval: IntervalRow | IntervalDraft & { id?: string }): string {
  const start = 'start' in interval ? interval.start : null;
  const finish = 'finish' in interval ? interval.finish : null;
  const minutes = interval.accountingMinutes ?? 0;
  const date = interval.accountingDate ?? '';

  if (start != null && finish == null) {
    return `Идёт с ${formatTimerStartClock(start)}`;
  }
  if (start != null && finish != null) {
    const s = new Date(start);
    const f = new Date(finish);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(s.getHours())}:${pad(s.getMinutes())} → ${pad(f.getHours())}:${pad(f.getMinutes())} · ${formatMinutes(minutes)}`;
  }
  return `${date} · ${formatMinutes(minutes)}`;
}

function intervalToEditorValue(interval: IntervalRow): IntervalEditorValue {
  const mode = interval.start != null && interval.finish != null ? 'interval' : 'date';
  return {
    id: interval.id,
    mode,
    start: interval.start,
    finish: interval.finish,
    accountingMinutes: interval.accountingMinutes,
    accountingDate: interval.accountingDate,
  };
}

/** Форма тикета: карусель из 3 страниц без подписей табов. */
export function TicketForm({ ticketId, onSaved, onDeleted }: TicketFormProps) {
  const existing = ticketId ? getTicket(ticketId) : null;
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const pagesRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const tagFieldFocusedRef = useRef(false);

  const { data: timerRows } = useLiveQuery(activeTimerLiveSelect());
  const activeForTicket = ticketId
    ? (timerRows ?? []).find((row) => row.ticketId === ticketId) ?? null
    : null;
  const isThisTicketRunning = activeForTicket != null;

  const [pageWidth, setPageWidth] = useState(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [intervals, setIntervals] = useState<IntervalRow[]>(() =>
    ticketId ? listIntervalsForTicket(ticketId) : [],
  );
  const [draftIntervals, setDraftIntervals] = useState<IntervalEditorValue[]>([]);
  const [effectiveText, setEffectiveText] = useState(() =>
    existing ? formatMinutes(existing.accountingMinutes) : '',
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    () => existing?.tags.map((tag) => tag.id) ?? [],
  );
  const [availableTags, setAvailableTags] = useState<TagRow[]>(() => listActiveTags());
  const [tagQuery, setTagQuery] = useState('');
  const [tagFieldFocused, setTagFieldFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorInitial, setEditorInitial] = useState<IntervalEditorValue | null>(null);
  const [editorDraftIndex, setEditorDraftIndex] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isThisTicketRunning || !activeForTicket) {
      return;
    }
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isThisTicketRunning, activeForTicket]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const screenTitle = title.trim() || (ticketId ? 'Тикет' : 'Новый тикет');

  useLayoutEffect(() => {
    navigation.setOptions({
      title: screenTitle,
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
  }, [navigation, screenTitle]);

  const displayIntervals: (IntervalRow | (IntervalEditorValue & { id?: string }))[] = ticketId
    ? intervals
    : draftIntervals;

  const durationSum = useMemo(
    () =>
      sumIntervalDurations(
        displayIntervals.map((item) => ({
          start: item.start ?? null,
          finish: item.finish ?? null,
          accountingMinutes: item.accountingMinutes ?? 0,
        })),
      ),
    [displayIntervals],
  );

  const parsedEffective = useMemo(() => parseMinutes(effectiveText), [effectiveText]);
  const showDurationFill = durationSum > 0 && parsedEffective !== durationSum;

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

  function refreshIntervals() {
    if (!ticketId) {
      return;
    }
    setIntervals(listIntervalsForTicket(ticketId));
  }

  function onPagesLayout(event: LayoutChangeEvent) {
    const width = Math.round(event.nativeEvent.layout.width);
    if (width > 0 && width !== pageWidth) {
      setPageWidth(width);
    }
  }

  function onPagesMomentumEnd(_event: NativeSyntheticEvent<NativeScrollEvent>) {
    // pages are unlabeled; no state needed beyond scroll position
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
      setAvailableTags(listActiveTags());
      selectTag(tag);
    } catch {
      Alert.alert('Тег', 'Введите название тега');
    }
  }

  function openCreateInterval() {
    setEditorInitial({
      mode: 'date',
      accountingDate: toAccountingDate(new Date()),
      accountingMinutes: null,
      start: null,
      finish: null,
    });
    setEditorDraftIndex(null);
    setEditorOpen(true);
  }

  function openEditInterval(interval: IntervalRow | IntervalEditorValue, draftIndex?: number) {
    if ('id' in interval && interval.id && ticketId) {
      const row = intervals.find((item) => item.id === interval.id);
      if (row) {
        setEditorInitial(intervalToEditorValue(row));
        setEditorDraftIndex(null);
        setEditorOpen(true);
        return;
      }
    }
    setEditorInitial(interval as IntervalEditorValue);
    setEditorDraftIndex(draftIndex ?? null);
    setEditorOpen(true);
  }

  function handleEditorSave(draft: IntervalEditorValue) {
    if (!ticketId) {
      if (editorDraftIndex != null) {
        setDraftIntervals((current) =>
          current.map((item, index) => (index === editorDraftIndex ? draft : item)),
        );
      } else {
        setDraftIntervals((current) => [...current, draft]);
      }
      if (draft.accountingMinutes != null && effectiveText.trim().length === 0) {
        setEffectiveText(formatMinutes(draft.accountingMinutes));
      }
      setEditorOpen(false);
      return;
    }

    try {
      if (draft.id) {
        const row = intervals.find((item) => item.id === draft.id);
        if (row && row.start != null && row.finish == null) {
          patchIntervalMinutes(draft.id, draft.accountingMinutes!);
        } else {
          updateClosedInterval(draft.id, draft);
        }
      } else {
        addIntervalFromDraft(ticketId, draft);
      }
      refreshIntervals();
      setEditorOpen(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось сохранить отрезок';
      Alert.alert('Отрезок', message);
    }
  }

  function handleEditorDelete() {
    if (!editorInitial) {
      return;
    }
    Alert.alert('Удалить отрезок?', '', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          if (!ticketId) {
            if (editorDraftIndex != null) {
              setDraftIntervals((current) => current.filter((_, index) => index !== editorDraftIndex));
            }
            setEditorOpen(false);
            return;
          }
          if (editorInitial.id) {
            const row = intervals.find((item) => item.id === editorInitial.id);
            if (row && row.start != null && row.finish == null) {
              cancelOpenInterval(ticketId);
            } else {
              deleteInterval(editorInitial.id);
              recomputeTicketAggregates(ticketId);
            }
            refreshIntervals();
          }
          setEditorOpen(false);
        },
      },
    ]);
  }

  function handleSave() {
    setMenuOpen(false);
    const effective = parsedEffective;
    if (effective == null || effective <= 0) {
      Alert.alert('Эффективное время', 'Укажите эффективное время больше нуля');
      return;
    }

    if (!ticketId) {
      if (draftIntervals.length === 0) {
        Alert.alert('Отрезки', 'Добавьте хотя бы один отрезок');
        return;
      }
      setSaving(true);
      try {
        createTicketWithIntervals(
          { title, description, tagIds: selectedTagIds },
          draftIntervals,
          effective,
        );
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
      updateTicketMeta(ticketId, {
        title,
        description,
        tagIds: selectedTagIds,
        accountingMinutes: effective,
      });
      onSaved();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось сохранить тикет';
      Alert.alert('Ошибка', message);
    } finally {
      setSaving(false);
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
        stopTimer(ticketId);
      } else {
        startTimerOnTicket(ticketId);
      }
      refreshIntervals();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ошибка таймера';
      Alert.alert('Таймер', message);
    }
  }

  if (ticketId && !existing) {
    return (
      <View style={styles.missing}>
        <Text style={styles.missingText}>Тикет не найден</Text>
      </View>
    );
  }

  const stickyBottomPad = Math.max(insets.bottom, 8);
  const editorReadOnlyBounds = Boolean(
    editorInitial?.id &&
      intervals.some(
        (item) => item.id === editorInitial.id && item.start != null && item.finish == null,
      ),
  );

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <View style={styles.flex} onLayout={onPagesLayout}>
        {pageWidth > 0 ? (
          <ScrollView
            ref={pagesRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            decelerationRate="fast"
            snapToInterval={pageWidth}
            snapToAlignment="start"
            disableIntervalMomentum
            onMomentumScrollEnd={onPagesMomentumEnd}
          >
            {/* Page 1: title + description */}
            <ScrollView
              style={{ width: pageWidth }}
              contentContainerStyle={[styles.page, { paddingBottom: 24 + keyboardHeight }]}
              keyboardShouldPersistTaps="handled"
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
            </ScrollView>

            {/* Page 2: intervals + effective */}
            <ScrollView
              style={{ width: pageWidth }}
              contentContainerStyle={[styles.page, { paddingBottom: 24 + keyboardHeight }]}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.label}>Отрезки</Text>
              {displayIntervals.length === 0 ? (
                <Text style={styles.hint}>Пока нет отрезков</Text>
              ) : (
                displayIntervals.map((interval, index) => {
                  const key = 'id' in interval && interval.id ? interval.id : `draft-${index}`;
                  const open =
                    interval.start != null && (interval.finish == null || interval.finish === undefined);
                  return (
                    <Pressable
                      key={key}
                      style={[styles.intervalRow, open && styles.intervalRowOpen]}
                      onPress={() => openEditInterval(interval as IntervalEditorValue, index)}
                    >
                      <Text style={styles.intervalText}>{formatIntervalSummary(interval)}</Text>
                      {open && isThisTicketRunning && activeForTicket ? (
                        <Text style={styles.intervalElapsed}>
                          {formatElapsed(activeForTicket.startedAt, nowMs)}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })
              )}
              <Pressable style={styles.addIntervalButton} onPress={openCreateInterval}>
                <Text style={styles.addIntervalButtonText}>Добавить отрезок</Text>
              </Pressable>

              <Text style={styles.label}>Эффективное время</Text>
              <View style={styles.inputJoin}>
                <TextInput
                  style={[
                    styles.input,
                    styles.inputJoinField,
                    !showDurationFill ? styles.inputJoinFieldSolo : null,
                  ]}
                  value={effectiveText}
                  onChangeText={setEffectiveText}
                  placeholder="90, 1:30, 95 минут"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {showDurationFill ? (
                  <Pressable
                    style={styles.inputJoinButton}
                    onPress={() => setEffectiveText(formatMinutes(durationSum))}
                    accessibilityRole="button"
                    accessibilityLabel={`Подставить ${formatMinutes(durationSum)}`}
                  >
                    <Text style={styles.inputJoinButtonText}>{formatMinutes(durationSum)}</Text>
                  </Pressable>
                ) : null}
              </View>
            </ScrollView>

            {/* Page 3: tags */}
            <ScrollView
              style={{ width: pageWidth }}
              contentContainerStyle={[styles.page, { paddingBottom: 24 + keyboardHeight }]}
              keyboardShouldPersistTaps="handled"
            >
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
            </ScrollView>
          </ScrollView>
        ) : (
          <View style={styles.flex} />
        )}

        <View style={[styles.stickyFooter, { paddingBottom: stickyBottomPad }]}>
          <View style={styles.footerRow}>
            {ticketId ? (
              <Pressable
                style={[styles.timerFooterButton, saving && styles.saveButtonDisabled]}
                onPress={handleTimerToggle}
                accessibilityRole="button"
                accessibilityLabel={isThisTicketRunning ? 'Остановить таймер' : 'Запустить таймер'}
              >
                <Ionicons
                  name={isThisTicketRunning ? 'pause' : 'play'}
                  size={20}
                  color="#fff"
                />
              </Pressable>
            ) : null}
            <Pressable
              style={[styles.saveButton, saving && styles.saveButtonDisabled, styles.saveButtonFlex]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveButtonText}>{saving ? 'Сохранение…' : 'Сохранить'}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {editorOpen ? (
        <IntervalEditorModal
          key={`${editorInitial?.id ?? 'new'}-${editorDraftIndex ?? 'x'}`}
          visible
          initial={editorInitial}
          readOnlyBounds={editorReadOnlyBounds}
          onClose={() => setEditorOpen(false)}
          onSave={handleEditorSave}
          onDelete={
            editorInitial?.id || editorDraftIndex != null ? handleEditorDelete : undefined
          }
        />
      ) : null}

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
            {ticketId && isThisTicketRunning ? (
              <Pressable
                style={styles.menuItem}
                onPress={() => {
                  setMenuOpen(false);
                  Alert.alert('Отменить текущий отрезок?', 'Время этого запуска не сохранится.', [
                    { text: 'Нет', style: 'cancel' },
                    {
                      text: 'Отменить',
                      style: 'destructive',
                      onPress: () => {
                        cancelOpenInterval(ticketId);
                        refreshIntervals();
                      },
                    },
                  ]);
                }}
              >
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
  flex: { flex: 1, backgroundColor: '#fff' },
  page: { padding: 16 },
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  missingText: { fontSize: 16, color: '#6b7280' },
  headerMenuButton: { marginRight: 12, padding: 4 },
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
  multiline: { minHeight: 120, textAlignVertical: 'top' },
  hint: { fontSize: 14, color: '#6b7280', marginBottom: 8 },
  intervalRow: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    backgroundColor: '#f9fafb',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  intervalRowOpen: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
  },
  intervalText: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
    fontVariant: ['tabular-nums'],
  },
  intervalElapsed: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1d4ed8',
    fontVariant: ['tabular-nums'],
  },
  addIntervalButton: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  addIntervalButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  inputJoin: { flexDirection: 'row', alignItems: 'stretch' },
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
  tagChipText: { fontSize: 14, color: '#374151' },
  tagChipTextSelected: { color: '#fff' },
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
  suggestionText: { fontSize: 15, color: '#111827' },
  suggestionCreate: { fontSize: 15, color: '#2563eb', fontWeight: '500' },
  stickyFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e5e7eb',
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: '#fff',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timerFooterButton: {
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    backgroundColor: '#111827',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveButtonFlex: { flex: 1 },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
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
  menuItemText: { fontSize: 16, fontWeight: '600', color: '#111827' },
  menuItemDanger: { fontSize: 16, fontWeight: '600', color: '#b91c1c' },
  menuItemMuted: { fontSize: 16, color: '#6b7280' },
});
