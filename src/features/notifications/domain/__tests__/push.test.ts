import { pushAvailability, routeForNotification, toNotificationRow, toNotificationSettings } from '../push';

describe('pushAvailability', () => {
  it('needs a phone install outside Expo Go and a server', () => {
    expect(pushAvailability({ os: 'ios', executionEnvironment: 'standalone', serverConfigured: true })).toBe('available');
    expect(pushAvailability({ os: 'android', executionEnvironment: 'bare', serverConfigured: true })).toBe('available');
    expect(pushAvailability({ os: 'ios', executionEnvironment: 'storeClient', serverConfigured: true })).toBe('expo_go');
    expect(pushAvailability({ os: 'web', executionEnvironment: 'bare', serverConfigured: true })).toBe('unsupported');
    expect(pushAvailability({ os: 'ios', executionEnvironment: 'standalone', serverConfigured: false })).toBe('unsupported');
  });
});

describe('settings mapping', () => {
  it('defaults to everything on and round-trips', () => {
    expect(toNotificationSettings(null)).toEqual({ friendRequests: true, supports: true, rivalry: true });
    const s = toNotificationSettings({ friend_requests: false, supports: true, rivalry: false });
    expect(s).toEqual({ friendRequests: false, supports: true, rivalry: false });
    expect(toNotificationRow(s)).toEqual({ friend_requests: false, supports: true, rivalry: false });
  });
});

describe('routeForNotification', () => {
  it('opens Friends only for social pushes', () => {
    expect(routeForNotification({ kind: 'support', url: '/social' })).toBe('/social');
    expect(routeForNotification({ kind: 'support', url: '/admin-reports' })).toBeNull();
    expect(routeForNotification({ kind: 'reminder', url: '/social' })).toBeNull();
    expect(routeForNotification(undefined)).toBeNull();
  });

  it('opens the matching screen for a tapped reminder, and nothing else', () => {
    expect(routeForNotification({ kind: 'reminder', reminder: 'water' })).toBe('/hydration');
    expect(routeForNotification({ kind: 'reminder', reminder: 'weekly' })).toBe('/week-summary');
    expect(routeForNotification({ kind: 'reminder', reminder: 'pantry' })).toBe('/pantry');
    expect(routeForNotification({ kind: 'reminder', reminder: 'toString' })).toBeNull();
    expect(routeForNotification({ kind: 'reminder', reminder: '/admin-reports' })).toBeNull();
  });
});
