/**
 * notifications.ts — device notifications for the app.
 *
 * TWO kinds:
 *  • LOCAL  — scheduled on the phone itself (daily rashifal reminder). Works fully offline,
 *             no server / no Firebase needed.
 *  • PUSH   — the Expo push token is fetched + sent to our backend so the server can push
 *             (festival alerts, admin broadcasts). Delivery on Android needs FCM configured
 *             in the build (google-services.json); until then this fails silently and LOCAL
 *             notifications keep working.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerPushToken } from './api';
import { dailyReminderCopy, recordDailyReminder, syncDailyReminderInbox } from './dailyReminderInbox';

const isExpoGo =
  Constants.appOwnership === 'expo' ||
  (Constants as any).executionEnvironment === 'storeClient';

const DAILY_KEY = 'sy.dailyReminder';
const DAILY_ID = 'daily-rashifal';
const isDailyReminder = (notification: Notifications.Notification) => notification.request.identifier === DAILY_ID;

export async function syncDeliveredDailyReminders() {
  await syncDailyReminderInbox();
  if (isExpoGo) return;
  const presented = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(presented.filter(isDailyReminder).map(note => recordDailyReminder(note.date)));
}

// how a notification shows while the app is in the FOREGROUND
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      priority: Notifications.AndroidNotificationPriority.HIGH,
    }),
  });
} catch (_) {}

// Branded temple-bell sound, bundled at android/app/src/main/res/raw/bell.wav
export const BELL_SOUND = 'bell.wav';

// Industry standard: separate channels (categories) so the user can control each type in the
// system settings. Each plays the brand bell + gold light + a gentle vibration.
const CHANNELS = [
  { id: 'sy_general', name: 'General' },
  { id: 'sy_daily', name: 'Daily Rashifal' },
  { id: 'sy_panchang', name: 'Festivals & Panchang' },
  { id: 'sy_offers', name: 'Offers & Updates' },
  { id: 'sy_account', name: 'Account & Billing' },
];

// Android keeps the importance chosen when a channel was first created.
// Existing installs can enable alerts for those channels in system settings.
export async function needsAlertSettings(): Promise<boolean> {
  if (Platform.OS !== 'android' || isExpoGo) return false;
  if (!(await Notifications.getPermissionsAsync()).granted) return true;
  if (Number(Platform.Version) < 26) return false;
  const channels = await Notifications.getNotificationChannelsAsync();
  return channels.some(c => CHANNELS.some(ours => ours.id === c.id)
    && c.importance < Notifications.AndroidImportance.HIGH);
}

export async function ensureAndroidChannel() {
  if (Platform.OS !== 'android' || isExpoGo) return;
  for (const c of CHANNELS) {
    await Notifications.setNotificationChannelAsync(c.id, {
      name: c.name,
      importance: Notifications.AndroidImportance.HIGH,
      sound: BELL_SOUND,
      vibrationPattern: [0, 220, 180, 220],
      lightColor: '#e9b850',
    }).catch(() => {});
  }
}

export async function requestPermission(): Promise<boolean> {
  try {
    if (isExpoGo) return false;
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return true;
    const req = await Notifications.requestPermissionsAsync();
    return req.status === 'granted';
  } catch { return false; }
}

/** Fetch the native FCM device token and register it with the backend (server sends via FCM). */
export async function registerForPush(): Promise<string | null> {
  try {
    if (isExpoGo || !Device.isDevice) return null; // Expo Go SDK 53+ does not support remote push tokens
    await ensureAndroidChannel();
    if (!(await requestPermission())) return null;
    const res = await Notifications.getDevicePushTokenAsync(); // native FCM token on Android
    const token = res && typeof res.data === 'string' ? res.data : null;
    if (token) await registerPushToken(token);
    return token;
  } catch {
    return null; // FCM not ready yet or Expo Go → skip; local notifications still work
  }
}

export type DailyReminder = { on: boolean; hour: number; minute: number };

export async function getDailyReminder(): Promise<DailyReminder> {
  try {
    const r = await AsyncStorage.getItem(DAILY_KEY);
    return r ? JSON.parse(r) : { on: false, hour: 6, minute: 0 };
  } catch { return { on: false, hour: 6, minute: 0 }; }
}

/** Turn the daily "आज का राशिफल" reminder on/off at a chosen time (local, offline). */
export async function setDailyReminder(on: boolean, hour = 8, minute = 0, hi = true): Promise<boolean> {
  if (!isExpoGo) {
    try {
      if (on) {
        await ensureAndroidChannel();
        if (!(await requestPermission())) return false;
        await Notifications.scheduleNotificationAsync({
          identifier: DAILY_ID,
          content: {
            ...dailyReminderCopy(hi),
            sound: BELL_SOUND,
            data: { screen: 'DailyPrediction' },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'sy_daily' },
        });
      } else {
        await Notifications.cancelScheduledNotificationAsync(DAILY_ID);
      }
    } catch {
      return false;
    }
  }
  await AsyncStorage.setItem(DAILY_KEY, JSON.stringify({ on, hour, minute })).catch(() => {});
  return true;
}

/** Fires when a push ARRIVES while the app is open (foreground). Returns an unsubscribe fn. */
export function addReceivedListener(onReceived: (source: 'local' | 'push') => void) {
  try {
    if (isExpoGo) return () => {};
    const sub = Notifications.addNotificationReceivedListener(note => {
      if (!isDailyReminder(note)) { onReceived('push'); return; }
      void recordDailyReminder(note.date).then(() => onReceived('local')).catch(() => {});
    });
    return () => sub?.remove?.();
  } catch {
    return () => {};
  }
}

/** Deep-link when the user TAPS a notification. Returns an unsubscribe fn. */
export function addTapListener(onScreen: (screen: string, params?: any) => void) {
  try {
    if (isExpoGo) return () => {};
    let lastResponseKey: string | undefined;
    const handle = (resp: Notifications.NotificationResponse) => {
      if (resp.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const note = resp.notification;
      const key = `${note.request.identifier}:${note.date}`;
      if (key === lastResponseKey) return;
      lastResponseKey = key;
      if (isDailyReminder(note)) {
        Notifications.clearLastNotificationResponse();
        void recordDailyReminder(note.date, true).catch(() => {});
        onScreen('DailyPrediction', { dailyReminderId: key });
        return;
      }
      const data = resp?.notification?.request?.content?.data as any;
      if (data?.screen) onScreen(data.screen, data.params);
    };
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    try {
      const last = Notifications.getLastNotificationResponse();
      if (last && isDailyReminder(last.notification)) handle(last);
    } catch { /* The live subscription remains available. */ }
    return () => sub?.remove?.();
  } catch {
    return () => {};
  }
}

