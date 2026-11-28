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
 * Виджет таймера в шапке: play / elapsed + pause.
 * Старт и стоп не навигируют в тикет.
 */
export function HeaderTimerSlot() {
  const isVisible = useUiStore((state) => state.isTimerHeaderVisible);
  const { data: timerRows } = useLiveQuery(activeTimerLiveSelect());
  const timer = timerRows?.[0] ?? null;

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
    try {
      stopTimer();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось остановить таймер';
      Alert.alert('Таймер', message);
    }
  }

  if (!timer) {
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

  return (
    <View style={styles.container}>
      <ElapsedLabel key={timer.startedAt} startedAt={timer.startedAt} />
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
