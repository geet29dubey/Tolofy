import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';
import { getSupabase } from '@/api/supabase';
import { useSettingsStore } from '@/stores/settings';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/**
 * Asks for permission and registers this phone's push token with the server.
 * Does nothing on web, in simulators, without a backend, or without an EAS project id.
 */
export async function registerForPush(): Promise<'registered' | 'skipped' | 'denied'> {
  const sb = getSupabase();
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  if (Platform.OS === 'web' || !Device.isDevice || !sb || !projectId) return 'skipped';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Tolofy', importance: AndroidImportance.DEFAULT });
  }
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return 'denied';
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  const { error } = await sb.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw error;
  return 'registered';
}

/** Sends this user's notification preferences to the server (quiet hours apply to push and WhatsApp). */
export async function syncNotificationPrefs(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { pushEnabled, quietHours } = useSettingsStore.getState();
  await sb.rpc('set_notification_prefs', {
    p_payload: { push_enabled: pushEnabled, quiet_enabled: quietHours.enabled, quiet_start: quietHours.startHour, quiet_end: quietHours.endHour },
  });
}

/** Household repeat reminder: a local notification on this phone, no server needed. */
export async function scheduleRepeatReminder(days: number, title: string, body: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && !(await Notifications.requestPermissionsAsync()).granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data: { kind: 'repeat_reminder' } },
    trigger: { type: SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: days * 86_400, repeats: false },
  });
  return true;
}
