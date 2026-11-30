import { create } from 'zustand';

/** Эфемерное UI-состояние. Данные приложения хранятся в SQLite, а не здесь. */
type UiState = {
	isTimerHeaderVisible: boolean;
	setTimerHeaderVisible: (visible: boolean) => void;
	/** Режим мультивыбора в списке тикетов: на это время нижние табы скрываются. */
	isTicketSelectionActive: boolean;
	setTicketSelectionActive: (active: boolean) => void;
};

export const useUiStore = create<UiState>()((set) => ({
	isTimerHeaderVisible: true,
	setTimerHeaderVisible: (visible) => set({ isTimerHeaderVisible: visible }),
	isTicketSelectionActive: false,
	setTicketSelectionActive: (active) => set({ isTicketSelectionActive: active }),
}));
