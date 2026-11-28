import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatMinutes } from '../../lib/minutes';
import type { TagSummary } from '../../db/tickets';

type TicketListItemProps = {
  title: string | null;
  tags: TagSummary[];
  accountingMinutes: number;
  onPress: () => void;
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

/** Строка тикета в списке. */
export function TicketListItem({ title, tags, accountingMinutes, onPress }: TicketListItemProps) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.container, pressed && styles.pressed]}>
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
      <Text style={styles.minutes}>{formatMinutes(accountingMinutes)}</Text>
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
  pressed: {
    backgroundColor: '#f9fafb',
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
});
