import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TicketForm } from '$components/ticket/TicketForm';
import { getActiveTimerWithTicket } from '$db/activeTimer';

export default function StopTimerScreen() {
  const active = getActiveTimerWithTicket();
  const [finishAt] = useState(() => Date.now());

  function leaveToList() {
    router.replace('/');
  }

  if (!active) {
    return (
      <View style={styles.missing}>
        <Text style={styles.missingText}>Нет активного таймера</Text>
      </View>
    );
  }

  return (
    <TicketForm
      ticketId={active.ticketId}
      variant="timer-stop"
      initialFinish={finishAt}
      onSaved={leaveToList}
      onCancelled={leaveToList}
    />
  );
}

const styles = StyleSheet.create({
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  missingText: {
    fontSize: 16,
    color: '#6b7280',
  },
});
