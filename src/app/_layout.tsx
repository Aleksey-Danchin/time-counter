import { Tabs } from 'expo-router';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { db } from '../db/client';
import { HeaderTimerSlot } from '../components/HeaderTimerSlot';
import migrations from '../../drizzle/migrations';

export default function RootLayout() {
  // Миграции применяются при каждом старте приложения; на чистой базе создают схему v1.
  const { success, error } = useMigrations(db, migrations);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Не удалось открыть базу данных</Text>
        <Text style={styles.errorText}>{error.message}</Text>
      </View>
    );
  }

  if (!success) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Tabs screenOptions={{ headerRight: () => <HeaderTimerSlot /> }}>
      <Tabs.Screen name="index" options={{ title: 'Тикеты' }} />
      <Tabs.Screen name="tags" options={{ title: 'Теги' }} />
      <Tabs.Screen name="reports" options={{ title: 'Отчеты' }} />
      <Tabs.Screen name="settings" options={{ title: 'Настройки' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: '#b91c1c',
    textAlign: 'center',
  },
});
