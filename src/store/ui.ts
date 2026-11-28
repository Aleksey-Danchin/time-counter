import { create } from 'zustand';

/** Эфемерное UI-состояние. Данные приложения хранятся в SQLite, а не здесь. */
type UiState = {
  isTimerHeaderVisible: boolean;
  setTimerHeaderVisible: (visible: boolean) => void;
};

export const useUiStore = create<UiState>()((set) => ({
  isTimerHeaderVisible: true,
  setTimerHeaderVisible: (visible) => set({ isTimerHeaderVisible: visible }),
}));
