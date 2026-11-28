import Ionicons from '@expo/vector-icons/Ionicons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { activeTimerLiveSelect, startTimer, stopTimer } from '$db/activeTimer';
import { formatElapsed } from '$lib/timer.utils';
import { useUiStore } from '$store/ui';

function ElapsedLabel({ startedAt }: { startedAt: number }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  return <Text style={styles.elapsed}>{formatElapsed(startedAt, nowMs)}</Text>;
}

/**
 * Шапка списка тикетов:
 * - play только если нет активных таймеров;
 * - pause + elapsed только если активен ровно один.
 */
export function HeaderTimerSlot() {
  const isVisible = useUiStore((state) => state.isTimerHeaderVisible);
  const { data: timerRows } = useLiveQuery(activeTimerLiveSelect());
  const timers = timerRows ?? [];
  const noneRunning = timers.length === 0;
  const single = timers.length === 1 ? timers[0]! : null;

  if (!isVisible) {
    return null;
  }

  function handleStart() {
    try {
      startTimer();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось запустить таймер';
      Alert.alert('Таймер', message);
    }
  }

  function handleStop() {
    if (!single) {
      return;
    }
    try {
      stopTimer(single.ticketId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось остановить таймер';
      Alert.alert('Таймер', message);
    }
  }

  if (noneRunning) {
    return (
      <View style={styles.container}>
        <Pressable
          onPress={handleStart}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Запустить таймер"
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <Ionicons name="play" size={22} color="#2563eb" />
        </Pressable>
      </View>
    );
  }

  if (single) {
    return (
      <View style={styles.container}>
        <ElapsedLabel key={single.startedAt} startedAt={single.startedAt} />
        <Pressable
          onPress={handleStop}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Остановить таймер"
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <Ionicons name="pause" size={22} color="#2563eb" />
        </Pressable>
      </View>
    );
  }

  // 2+ таймеров — управление только в строках списка / формах
  return null;
}

const styles = StyleSheet.create({
  container: {
    marginRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  elapsed: {
    fontVariant: ['tabular-nums'],
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  iconButton: {
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  pressed: {
    opacity: 0.7,
  },
});
