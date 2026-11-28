import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { TagSummary } from '$db/tickets';
import { formatMinutes } from '$lib/minutes.utils';
import { formatElapsed } from '$lib/timer.utils';

type TicketListItemProps = {
  title: string | null;
  tags: TagSummary[];
  accountingMinutes: number;
  isRunning?: boolean;
  runningStartedAt?: number | null;
  onPress: () => void;
  onStop?: () => void;
};

function displayTitle(title: string | null, tags: TagSummary[]): string {
  const trimmed = title?.trim();
  if (trimmed) {
    return trimmed;
  }
  if (tags.length > 0) {
    return tags[0]!.name;
  }
  return 'Без названия';
}

function RunningElapsed({ startedAt }: { startedAt: number }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  return <Text style={styles.runningMinutes}>{formatElapsed(startedAt, nowMs)}</Text>;
}

/** Строка тикета в списке. Бегущий — синий фон, elapsed + pause. */
export function TicketListItem({
  title,
  tags,
  accountingMinutes,
  isRunning = false,
  runningStartedAt = null,
  onPress,
  onStop,
}: TicketListItemProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        isRunning && styles.running,
        pressed && (isRunning ? styles.runningPressed : styles.pressed),
      ]}
    >
      <View style={styles.main}>
        <Text style={styles.title} numberOfLines={1}>
          {displayTitle(title, tags)}
        </Text>
        {tags.length > 0 ? (
          <Text style={styles.tags} numberOfLines={1}>
            {tags.map((tag) => tag.name).join(', ')}
          </Text>
        ) : null}
      </View>
      {isRunning && runningStartedAt != null ? (
        <View style={styles.runningActions}>
          <RunningElapsed startedAt={runningStartedAt} />
          {onStop ? (
            <Pressable
              onPress={(event) => {
                event.stopPropagation?.();
                onStop();
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Остановить таймер"
              style={({ pressed }) => [styles.stopButton, pressed && styles.pressed]}
            >
              <Ionicons name="pause" size={20} color="#1d4ed8" />
            </Pressable>
          ) : null}
        </View>
      ) : (
        <Text style={styles.minutes}>{formatMinutes(accountingMinutes)}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
    backgroundColor: '#fff',
  },
  running: {
    backgroundColor: '#eff6ff',
  },
  pressed: {
    backgroundColor: '#f9fafb',
  },
  runningPressed: {
    backgroundColor: '#dbeafe',
  },
  main: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '500',
    color: '#111827',
  },
  tags: {
    marginTop: 4,
    fontSize: 13,
    color: '#6b7280',
  },
  minutes: {
    fontSize: 14,
    color: '#374151',
    fontVariant: ['tabular-nums'],
  },
  runningActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  runningMinutes: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1d4ed8',
    fontVariant: ['tabular-nums'],
  },
  stopButton: {
    padding: 4,
  },
});
