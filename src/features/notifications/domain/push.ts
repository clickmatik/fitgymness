/**
 * Friends push notifications (session 71). Pure TypeScript. Push needs a real install of the app
 * (TestFlight / App Store / development build with push credentials): Expo Go and the web build
 * cannot receive them, so the app shows the preferences but explains that.
 */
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

/** Only the Friends screen may be opened from a notification tap (never an arbitrary route). */
export function routeForNotification(data: unknown): '/social' | null {
  const d = data as { kind?: unknown; url?: unknown } | null | undefined;
  return d && d.url === '/social' && typeof d.kind === 'string' && d.kind !== 'reminder' ? '/social' : null;
}
