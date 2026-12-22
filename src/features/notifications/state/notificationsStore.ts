import { create } from 'zustand';

import type { AlertPermission } from '@/features/workouts/data/restNotifier';
import { supabase } from '@/lib/supabase';

import { devicePushAvailability, devicePushToken, getPushPermission, requestPushPermission } from '../data/pushDevice';
import * as remote from '../data/pushRemote';
import { DEFAULT_NOTIFICATION_SETTINGS, type NotificationSettings, type PushAvailability } from '../domain/push';

interface NotificationsState {
  userId: string | null;
  settings: NotificationSettings;
  status: 'idle' | 'loading' | 'ready' | 'error';
  availability: PushAvailability;
  permission: AlertPermission;
  /** Token this device registered for `userId` (kept to unregister on sign-out). */
  registeredToken: string | null;
  load: (userId: string | null) => Promise<void>;
  save: (patch: Partial<NotificationSettings>) => Promise<boolean>;
  /** Asks for permission if needed and registers this device. */
  enable: () => Promise<AlertPermission>;
  /** Registers this device silently when permission was already granted (app start). */
  syncDevice: (userId: string | null) => Promise<void>;
  /** Removes this device's token from the server (before signing out). */
  forgetDevice: () => Promise<void>;
}

export const useNotificationsStore = create<NotificationsState>()((set, get) => ({
  userId: null,
  settings: { ...DEFAULT_NOTIFICATION_SETTINGS },
  status: 'idle',
  availability: devicePushAvailability(),
  permission: 'undetermined',
  registeredToken: null,
  load: async (userId) => {
    if (get().userId !== userId) set({ userId, settings: { ...DEFAULT_NOTIFICATION_SETTINGS }, status: 'idle', registeredToken: null });
    const permission = await getPushPermission();
    set({ permission });
    if (!supabase || !userId) return;
    if (get().status !== 'ready') set({ status: 'loading' });
    try {
      const settings = await remote.fetchNotificationSettings(supabase, userId);
      if (get().userId === userId) set({ settings, status: 'ready' });
    } catch {
      set({ status: 'error' });
    }
  },
  save: async (patch) => {
    const { userId, settings } = get();
    if (!supabase || !userId) return false;
    const next = { ...settings, ...patch };
    set({ settings: next });
    try {
      await remote.saveNotificationSettings(supabase, userId, next);
      return true;
    } catch {
      set({ settings });
      return false;
    }
  },
  enable: async () => {
    const permission = get().permission === 'granted' ? 'granted' : await requestPushPermission();
    set({ permission });
    if (permission === 'granted') await get().syncDevice(get().userId);
    return permission;
  },
  syncDevice: async (userId) => {
    if (!supabase || !userId || get().availability !== 'available') return;
    const device = await devicePushToken();
    if (!device) return;
    try {
      if (await remote.registerPushToken(supabase, device.token, device.platform)) set({ registeredToken: device.token });
    } catch {
      // Offline: tried again on the next app start.
    }
  },
  forgetDevice: async () => {
    const token = get().registeredToken;
    if (!supabase || !token) return;
    try {
      await remote.unregisterPushToken(supabase, token);
    } catch {
      // The server also drops tokens Expo reports as gone.
    }
    set({ registeredToken: null });
  },
}));
