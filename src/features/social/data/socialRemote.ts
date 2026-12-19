import type { SupabaseClient } from '@supabase/supabase-js';

import {
  asRequestResult,
  asShareResult,
  readPayload,
  type ActivityKind,
  type BlockedUser,
  type Connection,
  type ConnectionState,
  type FeedItem,
  type ReportReason,
  type RequestResult,
  type ShareRequest,
  type ShareResult,
  type SocialProfile,
} from '../domain/social';

/**
 * Social data over the network (Supabase). Other users are only reachable through the
 * security-definer functions of supabase/migrations/20261219000001_social.sql.
 * Every function throws SocialError on failure; the store turns it into a message.
 */
export type Client = Pick<SupabaseClient, 'from' | 'rpc'>;

export class SocialError extends Error {
  constructor(
    readonly code: string,
    readonly pgCode?: string,
  ) {
    super(`social: ${code}`);
  }
}

const fail = (what: string, error: { code?: string } | null): never => {
  throw new SocialError(what, error?.code);
};

interface ProfileRow {
  user_id: string;
  handle: string;
  display_name: string;
  share_activity: boolean;
}
const toProfile = (r: ProfileRow): SocialProfile => ({ userId: r.user_id, handle: r.handle, displayName: r.display_name, shareActivity: r.share_activity });

export async function fetchMyProfile(client: Client, userId: string): Promise<SocialProfile | null> {
  const { data, error } = await client.from('social_profiles').select('user_id, handle, display_name, share_activity').eq('user_id', userId).maybeSingle();
  if (error) fail('profile', error);
  return data ? toProfile(data as ProfileRow) : null;
}

/** Creates or updates the caller's social profile. */
export async function saveMyProfile(client: Client, userId: string, p: { handle: string; displayName: string; shareActivity: boolean }, exists: boolean): Promise<SocialProfile> {
  const row = { handle: p.handle, display_name: p.displayName, share_activity: p.shareActivity, updated_at: new Date().toISOString() };
  const query = exists ? client.from('social_profiles').update(row).eq('user_id', userId) : client.from('social_profiles').insert({ ...row, user_id: userId });
  const { data, error } = await query.select('user_id, handle, display_name, share_activity').single();
  if (error) fail('saveProfile', error);
  return toProfile(data as ProfileRow);
}

/** Removes the caller's social profile and everything they shared. Friendships stay until removed. */
export async function deleteMyProfile(client: Client, userId: string): Promise<void> {
  const events = await client.from('activity_events').delete().eq('user_id', userId);
  if (events.error) fail('deleteActivity', events.error);
  const { error } = await client.from('social_profiles').delete().eq('user_id', userId);
  if (error) fail('deleteProfile', error);
}

export async function deleteMyActivity(client: Client, userId: string): Promise<void> {
  const { error } = await client.from('activity_events').delete().eq('user_id', userId);
  if (error) fail('deleteActivity', error);
}

export async function sendFriendRequest(client: Client, handle: string): Promise<RequestResult> {
  const { data, error } = await client.rpc('social_send_request', { p_handle: handle });
  if (error) fail('request', error);
  return asRequestResult(data) ?? fail('request', null);
}

export async function respondFriendRequest(client: Client, friendshipId: string, accept: boolean): Promise<boolean> {
  const { data, error } = await client.rpc('social_respond_request', { p_friendship: friendshipId, p_accept: accept });
  if (error) fail('respond', error);
  return data === 'accepted' || data === 'declined';
}

export async function removeFriend(client: Client, userId: string): Promise<void> {
  const { error } = await client.rpc('social_remove_friend', { p_user: userId });
  if (error) fail('remove', error);
}

export async function blockUser(client: Client, userId: string): Promise<void> {
  const { error } = await client.rpc('social_block', { p_user: userId });
  if (error) fail('block', error);
}

export async function unblockUser(client: Client, userId: string): Promise<void> {
  const { error } = await client.rpc('social_unblock', { p_user: userId });
  if (error) fail('unblock', error);
}

const STATES: readonly ConnectionState[] = ['friend', 'incoming', 'outgoing'];

export async function fetchConnections(client: Client): Promise<Connection[]> {
  const { data, error } = await client.rpc('social_connections');
  if (error) fail('connections', error);
  return ((data ?? []) as Record<string, unknown>[])
    .filter((r) => STATES.includes(r.state as ConnectionState))
    .map((r) => ({
      friendshipId: String(r.friendship_id),
      userId: String(r.user_id),
      handle: String(r.handle ?? ''),
      displayName: String(r.display_name ?? ''),
      state: r.state as ConnectionState,
      since: String(r.since ?? ''),
    }));
}

export async function fetchBlocked(client: Client): Promise<BlockedUser[]> {
  const { data, error } = await client.rpc('social_blocked_users');
  if (error) fail('blocked', error);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({ userId: String(r.user_id), handle: String(r.handle ?? ''), displayName: String(r.display_name ?? '') }));
}

export async function fetchFeed(client: Client, limit = 30): Promise<FeedItem[]> {
  const { data, error } = await client.rpc('social_feed', { p_before: null, p_limit: limit });
  if (error) fail('feed', error);
  const items: FeedItem[] = [];
  for (const r of (data ?? []) as Record<string, unknown>[]) {
    const kind = String(r.kind) as ActivityKind;
    const payload = readPayload(kind, r.payload);
    if (!payload) continue;
    items.push({
      eventId: String(r.event_id),
      userId: String(r.user_id),
      handle: String(r.handle ?? ''),
      displayName: String(r.display_name ?? ''),
      kind,
      payload,
      occurredAt: String(r.occurred_at),
      supportCount: Number(r.support_count) || 0,
      supportedByMe: r.supported_by_me === true,
      mine: r.mine === true,
    });
  }
  return items;
}

export async function shareActivity(client: Client, req: ShareRequest): Promise<ShareResult> {
  const { data, error } = await client.rpc('social_share_activity', { p_source_key: req.sourceKey, p_kind: req.kind, p_payload: req.payload, p_occurred_at: req.occurredAt });
  if (error) fail('share', error);
  return asShareResult(data) ?? fail('share', null);
}

export async function setSupport(client: Client, eventId: string, on: boolean): Promise<void> {
  const { error } = on ? await client.rpc('social_support', { p_event: eventId }) : await client.rpc('social_unsupport', { p_event: eventId });
  if (error) fail('support', error);
}

export async function reportUser(client: Client, userId: string, eventId: string | null, reason: ReportReason, note: string): Promise<boolean> {
  const { data, error } = await client.rpc('social_report', { p_user: userId, p_event: eventId, p_reason: reason, p_note: note });
  if (error) fail('report', error);
  return data === 'reported';
}
