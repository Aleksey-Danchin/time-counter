import { router } from 'expo-router';

import { TicketForm } from '../../components/ticket/TicketForm';

export default function NewTicketScreen() {
  return (
    <TicketForm
      onSaved={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/');
        }
      }}
    />
  );
}
