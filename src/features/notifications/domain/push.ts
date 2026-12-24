/**
 * Friends push notifications (session 71). Pure TypeScript. Push needs a real install of the app
 * (TestFlight / App Store / development build with push credentials): Expo Go and the web build
 * cannot receive them, so the app shows the preferences but explains that.
 */
import { REMINDER_ROUTES, type ReminderKind } from '@/features/reminders/domain/reminders';

export interface NotificationSettings {
  friendRequests: boolean;
  supports: boolean;
  rivalry: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = { friendRequests: true, supports: true, rivalry: true };

export type PushAvailability = 'available' | 'expo_go' | 'unsupported';

/** Whether this install can receive push: only iOS/Android outside Expo Go, with a server. */
export function pushAvailability(input: { os: string; executionEnvironment: string | undefined; serverConfigured: boolean }): PushAvailability {
  if (!input.serverConfigured || (input.os !== 'ios' && input.os !== 'android')) return 'unsupported';
  if (input.executionEnvironment === 'storeClient') return 'expo_go';
  return 'available';
}

/** Server row → settings (missing row = defaults). */
export function toNotificationSettings(row: Record<string, unknown> | null | undefined): NotificationSettings {
  if (!row) return { ...DEFAULT_NOTIFICATION_SETTINGS };
  return { friendRequests: row.friend_requests !== false, supports: row.supports !== false, rivalry: row.rivalry !== false };
}

export function toNotificationRow(s: NotificationSettings): { friend_requests: boolean; supports: boolean; rivalry: boolean } {
  return { friend_requests: s.friendRequests, supports: s.supports, rivalry: s.rivalry };
}

/**
 * Screen opened by a notification tap. Only fixed routes: Friends for social pushes, and the
 * matching screen for a local reminder (never a route taken from the notification itself).
 */
export function routeForNotification(data: unknown): string | null {
  const d = data as { kind?: unknown; url?: unknown; reminder?: unknown } | null | undefined;
  if (!d || typeof d.kind !== 'string') return null;
  if (d.kind === 'reminder') return typeof d.reminder === 'string' && Object.prototype.hasOwnProperty.call(REMINDER_ROUTES, d.reminder) ? REMINDER_ROUTES[d.reminder as ReminderKind] : null;
  return d.url === '/social' ? '/social' : null;
}
