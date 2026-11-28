import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { DayHeader } from '$components/ticket/DayHeader';
import { TicketListItem } from '$components/ticket/TicketListItem';
import { activeTimerLiveSelect } from '$db/activeTimer';
import { loadTagsForTicketIds, ticketsLiveSelect } from '$db/tickets';
import { groupTicketsByDay } from '$lib/tickets.utils';

export default function TicketsScreen() {
  const { data: ticketRows } = useLiveQuery(ticketsLiveSelect());
  const { data: timerRows } = useLiveQuery(activeTimerLiveSelect());
  const activeTimer = timerRows?.[0] ?? null;

  const ticketsWithTags = useMemo(() => {
    const rows = ticketRows ?? [];
    const tagsByTicket = loadTagsForTicketIds(rows.map((row) => row.id));
    return rows.map((row) => ({
      ...row,
      tags: tagsByTicket.get(row.id) ?? [],
    }));
  }, [ticketRows]);

  const sections = useMemo(() => groupTicketsByDay(ticketsWithTags), [ticketsWithTags]);

  return (
    <View style={styles.screen}>
      {sections.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Тикетов пока нет</Text>
          <Text style={styles.emptySubtitle}>Нажмите «+ Новый тикет» или play в шапке</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled
          renderSectionHeader={({ section }) => (
            <DayHeader date={section.date} totalMinutes={section.totalMinutes} />
          )}
          renderItem={({ item }) => {
            const isRunning = activeTimer?.ticketId === item.id;
            return (
              <TicketListItem
                title={item.title}
                tags={item.tags}
                accountingMinutes={item.accountingMinutes}
                isRunning={isRunning}
                runningStartedAt={isRunning ? activeTimer.startedAt : null}
                onPress={() => router.push(`/ticket/${item.id}`)}
              />
            );
          }}
          contentContainerStyle={styles.listContent}
        />
      )}

      <View style={styles.actionsBar}>
        <Pressable
          style={({ pressed }) => [styles.addButton, pressed && styles.addButtonPressed]}
          onPress={() => router.push('/ticket/new')}
          accessibilityRole="button"
          accessibilityLabel="Создать тикет"
        >
          <Text style={styles.addButtonText}>+ Новый тикет</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  listContent: {
    paddingBottom: 16,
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
    textAlign: 'center',
  },
  actionsBar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e5e7eb',
    backgroundColor: '#fff',
  },
  addButton: {
    backgroundColor: '#111827',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonPressed: {
    opacity: 0.85,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
