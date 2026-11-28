import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { activeTimerLiveSelect, startTimer } from '$db/activeTimer';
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
 * Виджет таймера в шапке: старт / живое время + стоп.
 * Время считается от `startedAt` в БД, не от таймера в памяти.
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
      const started = startTimer();
      router.push(`/ticket/${started.ticketId}?timer=1`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось запустить таймер';
      Alert.alert('Таймер', message);
    }
  }

  function handleStop() {
    if (!timer) {
      return;
    }
    router.push('/ticket/stop');
  }

  function openDraft() {
    if (!timer) {
      return;
    }
    router.push(`/ticket/${timer.ticketId}?timer=1`);
  }

  if (!timer) {
    return (
      <View style={styles.container}>
        <Pressable
          onPress={handleStart}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Запустить таймер"
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>Старт</Text>
        </Pressable>
      </View>
    );
  }

  const elapsed = formatElapsed(timer.startedAt);

  return (
    <View style={styles.container}>
      <Pressable
        onPress={openDraft}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Таймер ${elapsed}, открыть черновик`}
        style={({ pressed }) => [styles.elapsedHit, pressed && styles.pressed]}
      >
        <ElapsedLabel key={timer.startedAt} startedAt={timer.startedAt} />
      </Pressable>
      <Pressable
        onPress={handleStop}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Остановить таймер"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.actionText}>Стоп</Text>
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
  elapsedHit: {
    paddingVertical: 4,
  },
  elapsed: {
    fontVariant: ['tabular-nums'],
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  button: {
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  actionText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  pressed: {
    opacity: 0.7,
  },
});
