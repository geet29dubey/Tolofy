import i18n from './index';
import { useSettingsStore, type Language } from '@/stores/settings';

export function setAppLanguage(lng: Language): void {
  useSettingsStore.getState().setLanguage(lng);
  void i18n.changeLanguage(lng);
}
