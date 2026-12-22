import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { expoRestNotifier, type AlertPermission } from '@/features/workouts/data/restNotifier';
import { isSupabaseConfigured } from '@/lib/supabase';

import { pushAvailability, type PushAvailability } from '../domain/push';

/** Device side of push: availability, permission (shared with reminders) and the Expo push token. */
export function devicePushAvailability(): PushAvailability {
  return pushAvailability({ os: Platform.OS, executionEnvironment: Constants.executionEnvironment, serverConfigured: isSupabaseConfigured });
}

export const getPushPermission = (): Promise<AlertPermission> => expoRestNotifier.getPermission();
export const requestPushPermission = (): Promise<AlertPermission> => expoRestNotifier.requestPermission();

/** The Expo push token, or null when this install cannot receive push or permission is missing. */
export async function devicePushToken(): Promise<{ token: string; platform: 'ios' | 'android' } | null> {
  if (devicePushAvailability() !== 'available') return null;
  if ((await getPushPermission()) !== 'granted') return null;
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return { token: data, platform: Platform.OS === 'ios' ? 'ios' : 'android' };
  } catch {
    return null; // no push credentials in this build
  }
}
