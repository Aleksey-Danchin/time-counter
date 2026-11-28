import { StyleSheet, Text, View } from 'react-native';

import { useUiStore } from '../store/ui';

/**
 * Заглушка виджета таймера в шапке. Логика таймера появится в M2.
 * Видимость управляется через Zustand-стор.
 */
export function HeaderTimerSlot() {
  const isVisible = useUiStore((state) => state.isTimerHeaderVisible);
  if (!isVisible) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.text}>Таймер --:--</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginRight: 16,
  },
  text: {
    fontVariant: ['tabular-nums'],
    fontSize: 15,
  },
});
