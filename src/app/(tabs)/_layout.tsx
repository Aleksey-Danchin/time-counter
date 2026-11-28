import { Tabs } from 'expo-router';

import { HeaderTimerSlot } from '../../components/HeaderTimerSlot';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerRight: () => <HeaderTimerSlot /> }}>
      <Tabs.Screen name="index" options={{ title: 'Тикеты' }} />
      <Tabs.Screen name="tags" options={{ title: 'Теги' }} />
      <Tabs.Screen name="reports" options={{ title: 'Отчеты' }} />
      <Tabs.Screen name="settings" options={{ title: 'Настройки' }} />
    </Tabs>
  );
}
