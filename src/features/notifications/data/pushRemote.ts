import type { SupabaseClient } from '@supabase/supabase-js';

import { toNotificationRow, toNotificationSettings, type NotificationSettings } from '../domain/push';

/** Server calls for Friends push (supabase/migrations/20261222000002_push_notifications.sql). */
type Client = Pick<SupabaseClient, 'from' | 'rpc'>;

export async function fetchNotificationSettings(client: Client, userId: string): Promise<NotificationSettings> {
  const { data, error } = await client.from('notification_settings').select('friend_requests, supports, rivalry').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(`notification_settings: ${error.code ?? 'error'}`);
  return toNotificationSettings(data as Record<string, unknown> | null);
}

export async function saveNotificationSettings(client: Client, userId: string, s: NotificationSettings): Promise<void> {
  const { error } = await client.from('notification_settings').upsert({ user_id: userId, ...toNotificationRow(s), updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw new Error(`notification_settings save: ${error.code ?? 'error'}`);
}

export async function registerPushToken(client: Client, token: string, platform: 'ios' | 'android'): Promise<boolean> {
  const { data, error } = await client.rpc('push_register', { p_token: token, p_platform: platform });
  if (error) throw new Error(`push_register: ${error.code ?? 'error'}`);
  return data === 'registered';
}

export async function unregisterPushToken(client: Client, token: string): Promise<void> {
  const { error } = await client.rpc('push_unregister', { p_token: token });
  if (error) throw new Error(`push_unregister: ${error.code ?? 'error'}`);
}
