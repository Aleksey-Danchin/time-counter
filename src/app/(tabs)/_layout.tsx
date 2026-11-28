import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';

import { HeaderTimerSlot } from '$components/HeaderTimerSlot';

type IconName = ComponentProps<typeof Ionicons>['name'];

function TabIcon({
  name,
  color,
  size,
}: {
  name: IconName;
  color: string;
  size: number;
}) {
  return <Ionicons name={name} size={size} color={color} />;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerRight: () => <HeaderTimerSlot />,
        tabBarActiveTintColor: '#111827',
        tabBarInactiveTintColor: '#9ca3af',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Тикеты',
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="list-outline" color={String(color)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="tags"
        options={{
          title: 'Теги',
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="pricetags-outline" color={String(color)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: 'Отчеты',
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="bar-chart-outline" color={String(color)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Настройки',
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="settings-outline" color={String(color)} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
