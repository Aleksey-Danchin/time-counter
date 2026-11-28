import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, useNavigation } from 'expo-router';
import { useLayoutEffect, useMemo } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { HeaderTimerSlot } from '../../components/HeaderTimerSlot';
import { DayHeader } from '../../components/ticket/DayHeader';
import { TicketListItem } from '../../components/ticket/TicketListItem';
import { loadTagsForTicketIds, ticketsLiveSelect } from '../../db/tickets';
import { groupTicketsByDay } from '../../lib/tickets';

export default function TicketsScreen() {
  const navigation = useNavigation();
  const { data: ticketRows } = useLiveQuery(ticketsLiveSelect());

  const ticketsWithTags = useMemo(() => {
    const rows = ticketRows ?? [];
    const tagsByTicket = loadTagsForTicketIds(rows.map((row) => row.id));
    return rows.map((row) => ({
      ...row,
      tags: tagsByTicket.get(row.id) ?? [],
    }));
  }, [ticketRows]);

  const sections = useMemo(() => groupTicketsByDay(ticketsWithTags), [ticketsWithTags]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.headerRight}>
          <Pressable
            onPress={() => router.push('/ticket/new')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Создать тикет"
          >
            <Text style={styles.addButton}>+</Text>
          </Pressable>
          <HeaderTimerSlot />
        </View>
      ),
    });
  }, [navigation]);

  if (sections.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Тикетов пока нет</Text>
        <Text style={styles.emptySubtitle}>Нажмите +, чтобы добавить первый</Text>
      </View>
    );
  }

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled
      renderSectionHeader={({ section }) => (
        <DayHeader date={section.date} totalMinutes={section.totalMinutes} />
      )}
      renderItem={({ item }) => (
        <TicketListItem
          title={item.title}
          tags={item.tags}
          accountingMinutes={item.accountingMinutes}
          onPress={() => router.push(`/ticket/${item.id}`)}
        />
      )}
      contentContainerStyle={styles.listContent}
    />
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: 24,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  emptySubtitle: {
    marginTop: 8,
    fontSize: 14,
    color: '#6b7280',
  },
  headerRight: {
    marginRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  addButton: {
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '400',
    color: '#111827',
    paddingHorizontal: 4,
  },
});
