import { router, useLocalSearchParams } from 'expo-router';

import { TicketForm } from '../../components/ticket/TicketForm';

export default function EditTicketScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const ticketId = Array.isArray(params.id) ? params.id[0] : params.id;

  function leave() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  return <TicketForm ticketId={ticketId} onSaved={leave} onDeleted={leave} />;
}
