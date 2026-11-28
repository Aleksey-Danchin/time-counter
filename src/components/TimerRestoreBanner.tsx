import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { activeTimerLiveSelect, updateTimerStart } from '$db/activeTimer';
import { formatTimerStartClock } from '$lib/timer.utils';

/**
 * Баннер активного таймера: «идёт с HH:MM», стоп и изменение старта.
 * Показывается, пока в БД есть active_timer (в т.ч. после перезапуска).
 */
export function TimerRestoreBanner() {
  const { data: timerRows } = useLiveQuery(activeTimerLiveSelect());
  const timer = timerRows?.[0] ?? null;
  const [iosPickerOpen, setIosPickerOpen] = useState(false);

  if (!timer) {
    return null;
  }

  function applyStart(selected: Date) {
    try {
      updateTimerStart(selected.getTime());
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось изменить старт';
      Alert.alert('Таймер', message);
    }
  }

  function openStartPicker() {
    const value = new Date(timer!.startedAt);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value,
        mode: 'date',
        onChange: (event, selectedDate) => {
          if (event.type !== 'set' || !selectedDate) {
            return;
          }
          DateTimePickerAndroid.open({
            value: selectedDate,
            mode: 'time',
            is24Hour: true,
            onChange: (timeEvent, selectedTime) => {
              if (timeEvent.type !== 'set' || !selectedTime) {
                return;
              }
              const merged = new Date(selectedDate);
              merged.setHours(selectedTime.getHours(), selectedTime.getMinutes(), 0, 0);
              applyStart(merged);
            },
          });
        },
      });
      return;
    }
    setIosPickerOpen(true);
  }

  function onIosChange(event: DateTimePickerEvent, selected?: Date) {
    if (event.type === 'dismissed') {
      setIosPickerOpen(false);
      return;
    }
    if (!selected) {
      return;
    }
    applyStart(selected);
  }

  const clock = formatTimerStartClock(timer.startedAt);

  return (
    <View style={styles.banner}>
      <Text style={styles.text}>Таймер идёт с {clock}</Text>
      <View style={styles.actions}>
        <Pressable
          onPress={openStartPicker}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Изменить старт таймера"
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.link}>Изменить старт</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/ticket/stop')}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Остановить таймер"
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.linkStrong}>Остановить</Text>
        </Pressable>
      </View>
      {Platform.OS === 'ios' && iosPickerOpen ? (
        <View style={styles.iosPicker}>
          <Pressable style={styles.iosDone} onPress={() => setIosPickerOpen(false)}>
            <Text style={styles.iosDoneText}>Готово</Text>
          </Pressable>
          <DateTimePicker
            value={new Date(timer.startedAt)}
            mode="datetime"
            display="spinner"
            onChange={onIosChange}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#eff6ff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#bfdbfe',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  text: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e3a8a',
  },
  actions: {
    flexDirection: 'row',
    gap: 16,
  },
  link: {
    fontSize: 14,
    color: '#2563eb',
  },
  linkStrong: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1d4ed8',
  },
  pressed: {
    opacity: 0.7,
  },
  iosPicker: {
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#bfdbfe',
    paddingTop: 4,
  },
  iosDone: {
    alignSelf: 'flex-end',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  iosDoneText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2563eb',
  },
});
