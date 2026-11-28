import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { findOrCreateTag, listActiveTags, type TagRow } from '../../db/tags';
import {
  createTicket,
  getTicket,
  softDeleteTicket,
  updateTicket,
  type TicketWithTags,
} from '../../db/tickets';
import { toAccountingDate } from '../../lib/dates';
import { formatMinutes, parseMinutes } from '../../lib/minutes';
import {
  isAccountedAbovePhysical,
  physicalMinutes,
  type TicketMode,
  validateTicketDraft,
  type TicketValidationError,
} from '../../lib/tickets';

type TicketFormProps = {
  ticketId?: string;
  onSaved: () => void;
  onDeleted?: () => void;
};

type PickerTarget = 'start' | 'finish' | 'date' | null;

const ERROR_LABELS: Record<TicketValidationError, string> = {
  accounting_minutes_required: 'Укажите учтенное время больше нуля (например 1:30 или 90 мин)',
  tags_required: 'Выберите хотя бы один тег',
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

function formatDateTime(ms: number): string {
  const date = new Date(ms);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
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

export function TicketForm({ ticketId, onSaved, onDeleted }: TicketFormProps) {
  const existing = ticketId ? getTicket(ticketId) : null;

  const [mode, setMode] = useState<TicketMode>(() => (existing ? ticketToMode(existing) : 'date'));
  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [start, setStart] = useState<number | null>(() => existing?.start ?? null);
  const [finish, setFinish] = useState<number | null>(() => existing?.finish ?? null);
  const [accountingDate, setAccountingDate] = useState(
    () => existing?.accountingDate ?? toAccountingDate(new Date()),
  );
  const [minutesText, setMinutesText] = useState(() =>
    existing ? formatMinutes(existing.accountingMinutes) : '',
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    () => existing?.tags.map((tag) => tag.id) ?? [],
  );
  const [availableTags, setAvailableTags] = useState<TagRow[]>(() => listActiveTags());
  const [newTagName, setNewTagName] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [saving, setSaving] = useState(false);

  const parsedMinutes = useMemo(() => parseMinutes(minutesText), [minutesText]);
  const physical = physicalMinutes(start, finish);
  const showPhysicalWarning =
    parsedMinutes != null && isAccountedAbovePhysical(parsedMinutes, physical);

  function switchMode(next: TicketMode) {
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

  function refreshTags() {
    setAvailableTags(listActiveTags());
  }

  function toggleTag(tagId: string) {
    setSelectedTagIds((current) =>
      current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId],
    );
  }

  function handleAddTag() {
    try {
      const tag = findOrCreateTag(newTagName);
      refreshTags();
      setSelectedTagIds((current) => (current.includes(tag.id) ? current : [...current, tag.id]));
      setNewTagName('');
    } catch {
      Alert.alert('Тег', 'Введите название тега');
    }
  }

  function onPickerChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') {
      setPickerTarget(null);
    }
    if (event.type === 'dismissed' || !selected) {
      return;
    }

    const value = selected.getTime();
    if (pickerTarget === 'start') {
      const nextFinish = finish != null && finish > value ? finish : defaultFinish(value);
      setStart(value);
      setFinish(nextFinish);
      fillMinutesIfEmpty(minutesText, value, nextFinish, setMinutesText);
    } else if (pickerTarget === 'finish') {
      setFinish(value);
      if (start != null) {
        fillMinutesIfEmpty(minutesText, start, value, setMinutesText);
      }
    } else if (pickerTarget === 'date') {
      setAccountingDate(toAccountingDate(selected));
    }
  }

  function handleSave() {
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
      if (ticketId) {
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
    if (!ticketId) {
      return;
    }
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

  if (ticketId && !existing) {
    return (
      <View style={styles.missing}>
        <Text style={styles.missingText}>Тикет не найден</Text>
      </View>
    );
  }

  const pickerValue = (() => {
    if (pickerTarget === 'start' && start != null) {
      return new Date(start);
    }
    if (pickerTarget === 'finish' && finish != null) {
      return new Date(finish);
    }
    if (pickerTarget === 'date') {
      const [y, m, d] = accountingDate.split('-').map(Number);
      return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
    }
    return new Date();
  })();

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.modeRow}>
        <Pressable
          style={[styles.modeButton, mode === 'date' && styles.modeButtonActive]}
          onPress={() => switchMode('date')}
        >
          <Text style={[styles.modeText, mode === 'date' && styles.modeTextActive]}>Дата</Text>
        </Pressable>
        <Pressable
          style={[styles.modeButton, mode === 'interval' && styles.modeButtonActive]}
          onPress={() => switchMode('interval')}
        >
          <Text style={[styles.modeText, mode === 'interval' && styles.modeTextActive]}>Интервал</Text>
        </Pressable>
      </View>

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

      {mode === 'interval' ? (
        <>
          <Text style={styles.label}>Старт</Text>
          <Pressable style={styles.pickerButton} onPress={() => setPickerTarget('start')}>
            <Text style={styles.pickerButtonText}>
              {start != null ? formatDateTime(start) : 'Выбрать'}
            </Text>
          </Pressable>

          <Text style={styles.label}>Финиш</Text>
          <Pressable style={styles.pickerButton} onPress={() => setPickerTarget('finish')}>
            <Text style={styles.pickerButtonText}>
              {finish != null ? formatDateTime(finish) : 'Выбрать'}
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.label}>Дата учета</Text>
          <Pressable style={styles.pickerButton} onPress={() => setPickerTarget('date')}>
            <Text style={styles.pickerButtonText}>{accountingDate}</Text>
          </Pressable>
        </>
      )}

      <Text style={styles.label}>Учтенное время</Text>
      <TextInput
        style={styles.input}
        value={minutesText}
        onChangeText={setMinutesText}
        placeholder="1:30 или 90 мин"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {physical != null ? (
        <Text style={styles.hint}>Физический интервал: {formatMinutes(physical)}</Text>
      ) : null}
      {showPhysicalWarning ? (
        <Text style={styles.warning}>
          Учтенное время больше физического интервала. Можно сохранить.
        </Text>
      ) : null}

      <Text style={styles.label}>Теги</Text>
      <View style={styles.tagsWrap}>
        {availableTags.map((tag) => {
          const selected = selectedTagIds.includes(tag.id);
          return (
            <Pressable
              key={tag.id}
              onPress={() => toggleTag(tag.id)}
              style={[styles.tagChip, selected && styles.tagChipSelected]}
            >
              <Text style={[styles.tagChipText, selected && styles.tagChipTextSelected]}>
                {tag.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.newTagRow}>
        <TextInput
          style={[styles.input, styles.newTagInput]}
          value={newTagName}
          onChangeText={setNewTagName}
          placeholder="Новый тег"
          autoCapitalize="none"
        />
        <Pressable style={styles.addTagButton} onPress={handleAddTag}>
          <Text style={styles.addTagButtonText}>Добавить</Text>
        </Pressable>
      </View>

      {errors.length > 0 ? (
        <View style={styles.errors}>
          {errors.map((error) => (
            <Text key={error} style={styles.errorText}>
              {error}
            </Text>
          ))}
        </View>
      ) : null}

      <Pressable
        style={[styles.saveButton, saving && styles.saveButtonDisabled]}
        onPress={handleSave}
        disabled={saving}
      >
        <Text style={styles.saveButtonText}>{saving ? 'Сохранение…' : 'Сохранить'}</Text>
      </Pressable>

      {ticketId ? (
        <Pressable style={styles.deleteButton} onPress={handleDelete}>
          <Text style={styles.deleteButtonText}>Удалить</Text>
        </Pressable>
      ) : null}

      {pickerTarget != null ? (
        <View style={styles.pickerContainer}>
          {Platform.OS === 'ios' ? (
            <Pressable style={styles.pickerDone} onPress={() => setPickerTarget(null)}>
              <Text style={styles.pickerDoneText}>Готово</Text>
            </Pressable>
          ) : null}
          <DateTimePicker
            value={pickerValue}
            mode={pickerTarget === 'date' ? 'date' : 'datetime'}
            onChange={onPickerChange}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 40,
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
  modeRow: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    alignItems: 'center',
  },
  modeButtonActive: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  modeText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
  modeTextActive: {
    color: '#fff',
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
  multiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  pickerButton: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  pickerButtonText: {
    fontSize: 16,
    color: '#111827',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    marginTop: 6,
    fontSize: 13,
    color: '#6b7280',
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
  newTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  newTagInput: {
    flex: 1,
  },
  addTagButton: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
  },
  addTagButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  errors: {
    marginTop: 16,
    gap: 4,
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 13,
  },
  saveButton: {
    marginTop: 24,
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
  deleteButton: {
    marginTop: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  deleteButtonText: {
    color: '#b91c1c',
    fontSize: 16,
    fontWeight: '500',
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
