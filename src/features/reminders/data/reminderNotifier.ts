import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { expoRestNotifier, type AlertPermission } from '@/features/workouts/data/restNotifier';

import { REMINDER_ID_PREFIX, type ReminderSpec } from '../domain/reminders';

/**
 * Repeating local notifications for reminders. On-device only: no push server, no token, nothing
 * leaves the phone. Every reminder id starts with REMINDER_ID_PREFIX, so replacing the set never
 * touches other notifications (the rest-timer alert).
 */
export interface ReminderContent {
  title: string;
  body: string;
}

export interface ReminderNotifier {
  getPermission: () => Promise<AlertPermission>;
  requestPermission: () => Promise<AlertPermission>;
  /** Cancels every scheduled reminder and schedules `specs` instead. */
  replaceAll: (specs: readonly ReminderSpec[], contentOf: (spec: ReminderSpec) => ReminderContent, channelName: string) => Promise<void>;
}

const CHANNEL_ID = 'reminders';

/** YYYY-MM-DD + time as a local Date (the phone's time zone). */
function localDate(key: string, hour: number, minute: number): Date {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, hour, minute);
}
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

export const expoReminderNotifier: ReminderNotifier = {
  // Notification permission is per app: the same answer as for rest alerts.
  getPermission: () => expoRestNotifier.getPermission(),
  requestPermission: () => expoRestNotifier.requestPermission(),
  async replaceAll(specs, contentOf, channelName) {
    if (!supported) return;
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of scheduled) {
      if (n.identifier.startsWith(REMINDER_ID_PREFIX)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
    if (specs.length === 0) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, { name: channelName, importance: AndroidImportance.DEFAULT });
    }
    for (const spec of specs) {
      const { title, body } = contentOf(spec);
      await Notifications.scheduleNotificationAsync({
        identifier: spec.id,
        content: { title, body, sound: 'default', data: { kind: 'reminder', reminder: spec.kind } },
        trigger: spec.date
          ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: localDate(spec.date, spec.hour, spec.minute), channelId: CHANNEL_ID }
          : spec.weekday == null
            ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: spec.hour, minute: spec.minute, channelId: CHANNEL_ID }
            : { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: spec.weekday, hour: spec.hour, minute: spec.minute, channelId: CHANNEL_ID },
      });
    }
  },
};
