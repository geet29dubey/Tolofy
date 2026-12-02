import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

export type Language = 'hi' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';

interface SettingsState {
  language: Language | null; // null until the user picks one
  themeMode: ThemeMode;
  quietHours: { enabled: boolean; startHour: number; endHour: number };
  pushEnabled: boolean;
  setPushEnabled: (v: boolean) => void;
  setLanguage: (l: Language) => void;
  setThemeMode: (m: ThemeMode) => void;
  setQuietHours: (q: SettingsState['quietHours']) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      language: null,
      themeMode: 'system',
      quietHours: { enabled: true, startHour: 21, endHour: 8 },
      pushEnabled: true,
      setPushEnabled: (pushEnabled) => set({ pushEnabled }),
      setLanguage: (language) => set({ language }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setQuietHours: (quietHours) => set({ quietHours }),
    }),
    { name: 'tolofy.settings', storage: persistStorage },
  ),
);
