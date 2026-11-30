import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useMemo, useState, type ComponentProps } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { AppDrawer } from '$components/AppDrawer';
import { HeaderTimerSlot } from '$components/HeaderTimerSlot';
import { useUiStore } from '$store/ui';

type IconName = ComponentProps<typeof Ionicons>['name'];

function TabIcon({ name, color, size }: { name: IconName; color: string; size: number }) {
	return <Ionicons name={name} size={size} color={color} />;
}

export default function TabsLayout() {
	const [drawerOpen, setDrawerOpen] = useState(false);
	const isSelectionActive = useUiStore((state) => state.isTicketSelectionActive);

	const edgeSwipeResponder = useMemo(
		() =>
			PanResponder.create({
				onMoveShouldSetPanResponder: (_event, gesture) =>
					gesture.dx > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
				onPanResponderRelease: (_event, gesture) => {
					if (gesture.dx > 28) {
						setDrawerOpen(true);
					}
				},
			}),
		[],
	);

	return (
		<View style={styles.root}>
			<Tabs
				screenOptions={{
					headerLeft: () => (
						<Pressable
							onPress={() => setDrawerOpen(true)}
							hitSlop={10}
							accessibilityRole="button"
							accessibilityLabel="Открыть меню"
							style={styles.drawerButton}
						>
							<Ionicons name="menu" size={24} color="#111827" />
						</Pressable>
					),
					headerRight: () => <HeaderTimerSlot />,
					tabBarActiveTintColor: '#111827',
					tabBarInactiveTintColor: '#9ca3af',
				}}
			>
				<Tabs.Screen
					name="index"
					options={{
						title: 'Тикеты',
						// В режиме мультивыбора нижнюю панель действий показываем вместо табов.
						tabBarStyle: isSelectionActive ? { display: 'none' } : undefined,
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

			<View style={styles.edgeSwipeZone} {...edgeSwipeResponder.panHandlers} />

			<AppDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
		</View>
	);
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
	},
	drawerButton: {
		marginLeft: 12,
		padding: 4,
	},
	edgeSwipeZone: {
		position: 'absolute',
		left: 0,
		top: 64,
		bottom: 64,
		width: 24,
	},
});
