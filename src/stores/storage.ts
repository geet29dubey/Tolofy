import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

/** Shared persistent storage for Zustand stores (UI state only, never secrets). */
export const persistStorage = createJSONStorage(() => AsyncStorage);
