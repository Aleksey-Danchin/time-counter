import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import {
	Animated,
	Dimensions,
	Modal,
	PanResponder,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type AppDrawerProps = {
	visible: boolean;
	onClose: () => void;
};

const DRAWER_WIDTH = Math.min(Math.round(Dimensions.get('window').width * 0.78), 320);

/** Боковое меню-заглушка (drawer) со слайд-анимацией и закрытием свайпом влево. */
export function AppDrawer({ visible, onClose }: AppDrawerProps) {
	const [mounted, setMounted] = useState(visible);
	const [progress] = useState(() => new Animated.Value(visible ? 1 : 0));

	if (visible && !mounted) {
		setMounted(true);
	}

	useEffect(() => {
		if (visible) {
			Animated.timing(progress, {
				toValue: 1,
				duration: 220,
				useNativeDriver: true,
			}).start();
			return;
		}
		Animated.timing(progress, {
			toValue: 0,
			duration: 180,
			useNativeDriver: true,
		}).start(({ finished }) => {
			if (finished) {
				setMounted(false);
			}
		});
	}, [visible, progress]);

	const panResponder = useMemo(
		() =>
			PanResponder.create({
				onMoveShouldSetPanResponder: (_event, gesture) =>
					gesture.dx < -10 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
				onPanResponderMove: (_event, gesture) => {
					const next = Math.max(0, Math.min(1, 1 + gesture.dx / DRAWER_WIDTH));
					progress.setValue(next);
				},
				onPanResponderRelease: (_event, gesture) => {
					if (gesture.dx < -DRAWER_WIDTH * 0.25 || gesture.vx < -0.5) {
						onClose();
					} else {
						Animated.timing(progress, {
							toValue: 1,
							duration: 150,
							useNativeDriver: true,
						}).start();
					}
				},
			}),
		[progress, onClose],
	);

	if (!mounted) {
		return null;
	}

	const translateX = progress.interpolate({
		inputRange: [0, 1],
		outputRange: [-DRAWER_WIDTH, 0],
	});

	return (
		<Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
			<View style={styles.root}>
				<Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
					<Pressable
						style={StyleSheet.absoluteFill}
						onPress={onClose}
						accessibilityLabel="Закрыть меню"
					/>
				</Animated.View>

				<Animated.View
					style={[styles.panelWrap, { width: DRAWER_WIDTH, transform: [{ translateX }] }]}
					{...panResponder.panHandlers}
				>
					<SafeAreaView edges={['top', 'bottom', 'left']} style={styles.panel}>
						<View style={styles.header}>
							<Text style={styles.title}>Time Counter</Text>
							<Pressable
								onPress={onClose}
								hitSlop={10}
								accessibilityRole="button"
								accessibilityLabel="Закрыть меню"
								style={styles.closeButton}
							>
								<Ionicons name="close" size={24} color="#111827" />
							</Pressable>
						</View>

						<View style={styles.body}>
							<Text style={styles.placeholder}>Разделы меню появятся позже</Text>
						</View>
					</SafeAreaView>
				</Animated.View>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
	},
	backdrop: {
		backgroundColor: 'rgba(0,0,0,0.35)',
	},
	panelWrap: {
		position: 'absolute',
		top: 0,
		bottom: 0,
		left: 0,
	},
	panel: {
		flex: 1,
		backgroundColor: '#fff',
		borderRightWidth: StyleSheet.hairlineWidth,
		borderRightColor: '#e5e7eb',
	},
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 14,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: '#e5e7eb',
	},
	title: {
		fontSize: 18,
		fontWeight: '700',
		color: '#111827',
	},
	closeButton: {
		padding: 4,
	},
	body: {
		flex: 1,
		padding: 16,
	},
	placeholder: {
		fontSize: 14,
		color: '#6b7280',
	},
});
