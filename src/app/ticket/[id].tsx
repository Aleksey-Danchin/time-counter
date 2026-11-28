import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useLayoutEffect } from 'react';

import { TicketForm } from '$components/ticket/TicketForm';

export default function EditTicketScreen() {
  const params = useLocalSearchParams<{ id: string; timer?: string }>();
  const navigation = useNavigation();
  const ticketId = Array.isArray(params.id) ? params.id[0] : params.id;
  const timerParam = Array.isArray(params.timer) ? params.timer[0] : params.timer;
  const isTimerDraft = timerParam === '1';

  useLayoutEffect(() => {
    navigation.setOptions({ title: isTimerDraft ? 'Таймер' : 'Тикет' });
  }, [navigation, isTimerDraft]);

  function leave() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  return (
    <TicketForm
      ticketId={ticketId}
      variant={isTimerDraft ? 'timer-draft' : 'default'}
      onSaved={leave}
      onDeleted={leave}
      onCancelled={leave}
    />
  );
}
