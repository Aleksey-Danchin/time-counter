import { StyleSheet, Text, View } from 'react-native';

import { formatMinutes } from '$lib/minutes.utils';

type DayHeaderProps = {
  date: string;
  totalMinutes: number;
};

/** Заголовок секции дня в списке тикетов. */
export function DayHeader({ date, totalMinutes }: DayHeaderProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.date}>{date}</Text>
      <Text style={styles.total}>{formatMinutes(totalMinutes)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#f3f4f6',
  },
  date: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  total: {
    fontSize: 14,
    color: '#4b5563',
    fontVariant: ['tabular-nums'],
  },
});
