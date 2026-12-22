import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuthStore } from '@/features/auth/state/authStore';

import { routeForNotification } from '../domain/push';

import { useNotificationsStore } from './notificationsStore';

/**
 * App-wide push wiring (root layout): registers this device for the signed-in user when
 * notification permission is already granted, and opens Friends when a Friends push is tapped.
 */
export function usePushSetup(): void {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const syncDevice = useNotificationsStore((s) => s.syncDevice);
  useEffect(() => {
    void syncDevice(userId);
  }, [userId, syncDevice]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const route = routeForNotification(response.notification.request.content.data);
      if (route) router.push(route);
    });
    return () => sub.remove();
  }, []);
}
