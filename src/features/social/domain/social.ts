/**
 * Social, first slice (FITGYMNESS_MASTER §5.12): handles, friend states, what can be shared and
 * how server answers map to messages. Pure TypeScript.
 *
 * What is shared is whitelisted here AND on the server (supabase/migrations/20261219000001_social.sql):
 * never body weight, calories, photos, journal or any other health data.
 */

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;
export const DISPLAY_NAME_MAX = 40;
export const REPORT_NOTE_MAX = 500;

export type HandleError = 'tooShort' | 'tooLong' | 'chars';

/** Lower-cases and trims what the user typed (and drops a leading @). */
export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase();
}

/** Validates a normalized handle: 3–20 of a–z, 0–9 and _. */
export function handleError(handle: string): HandleError | null {
  if (handle.length < HANDLE_MIN) return 'tooShort';
  if (handle.length > HANDLE_MAX) return 'tooLong';
  if (!/^[a-z0-9_]+$/.test(handle)) return 'chars';
  return null;
}

/** Suggests a valid handle from a display name ("Borja G." → "borja_g"), or '' when nothing usable. */
export function suggestHandle(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, HANDLE_MAX);
  return base.length >= HANDLE_MIN ? base : '';
}

export type ConnectionState = 'friend' | 'incoming' | 'outgoing';

export interface SocialProfile {
  userId: string;
  handle: string;
  displayName: string;
  shareActivity: boolean;
  /** Friendly Rivalry switch (off by default). */
  rivalryOptIn: boolean;
}

export interface Connection {
  friendshipId: string;
  userId: string;
  handle: string;
  displayName: string;
  state: ConnectionState;
  since: string;
}

export interface BlockedUser {
  userId: string;
  handle: string;
  displayName: string;
}

/** Splits the server list into the three groups the screen shows. */
export function groupConnections(list: readonly Connection[]): { incoming: Connection[]; outgoing: Connection[]; friends: Connection[] } {
  const byName = (a: Connection, b: Connection) => personName(a).localeCompare(personName(b));
  return {
    incoming: list.filter((c) => c.state === 'incoming'),
    outgoing: list.filter((c) => c.state === 'outgoing'),
    friends: list.filter((c) => c.state === 'friend').sort(byName),
  };
}

/** Name to show for a person: display name, else @handle. */
export function personName(p: { displayName: string; handle: string }): string {
  return p.displayName.trim() || (p.handle ? `@${p.handle}` : '');
}

// --- Sharing --------------------------------------------------------------

export type ActivityKind = 'workout' | 'record' | 'achievement' | 'streak';

export interface WorkoutActivity {
  name: string;
  durationMin?: number;
  exercises?: number;
  sets?: number;
}
export interface RecordActivity {
  exerciseId: string;
  weightKg?: number;
  reps?: number;
}
export interface AchievementActivity {
  achievementId: string;
}
export interface StreakActivity {
  days: number;
}

export type ActivityPayload = WorkoutActivity | RecordActivity | AchievementActivity | StreakActivity;

export interface ShareRequest {
  sourceKey: string;
  kind: ActivityKind;
  payload: Record<string, string | number>;
  occurredAt: string;
}

const NAME_MAX = 60;
const wholeOrUndefined = (n: number | null | undefined) => (n != null && Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined);
const compact = (o: Record<string, string | number | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string | number>;

/** A finished workout: name, minutes, exercises and completed sets. Never weights of the person. */
export function workoutShare(input: { sessionId: string; name: string; startedAt: string; durationSeconds: number | null; exercises: number; sets: number }): ShareRequest {
  return {
    sourceKey: `workout:${input.sessionId}`,
    kind: 'workout',
    occurredAt: input.startedAt,
    payload: compact({
      name: input.name.trim().slice(0, NAME_MAX),
      durationMin: input.durationSeconds != null && input.durationSeconds >= 60 ? wholeOrUndefined(input.durationSeconds / 60) : undefined,
      exercises: wholeOrUndefined(input.exercises),
      sets: wholeOrUndefined(input.sets),
    }),
  };
}

/** A set as the record builder needs it. */
export interface RecordSetInput {
  weightKg: number | null;
  reps: number | null;
  counted: boolean;
}

/**
 * One "record" post per exercise that set a record in a workout (max 5, like Power XP): the
 * heaviest counted set of that exercise (more reps break ties). Lifted weight only, never body data.
 */
export function recordShares(input: { sessionId: string; startedAt: string; records: { exerciseId: string; sets: readonly RecordSetInput[] }[] }): ShareRequest[] {
  const out: ShareRequest[] = [];
  for (const r of input.records.slice(0, 5)) {
    let best: { weightKg: number; reps: number | null } | null = null;
    for (const set of r.sets) {
      if (!set.counted || set.weightKg == null || !(set.weightKg > 0)) continue;
      if (!best || set.weightKg > best.weightKg || (set.weightKg === best.weightKg && (set.reps ?? 0) > (best.reps ?? 0))) best = { weightKg: set.weightKg, reps: set.reps };
    }
    out.push({
      sourceKey: `record:${input.sessionId}:${r.exerciseId}`,
      kind: 'record',
      occurredAt: input.startedAt,
      payload: compact({ exerciseId: r.exerciseId, weightKg: best ? Math.round(best.weightKg * 100) / 100 : undefined, reps: best ? wholeOrUndefined(best.reps) : undefined }),
    });
  }
  return out;
}

/** An unlocked achievement (shared by id; each device shows it in its own language). */
export function achievementShare(input: { achievementId: string; unlockedOn: string }): ShareRequest {
  return {
    sourceKey: `achievement:${input.achievementId}`,
    kind: 'achievement',
    occurredAt: `${input.unlockedOn}T12:00:00.000Z`,
    payload: { achievementId: input.achievementId },
  };
}

/** Reads a feed payload defensively (it comes from the network). */
export function readPayload(kind: string, payload: unknown): ActivityPayload | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, NAME_MAX) : undefined);
  switch (kind) {
    case 'workout': {
      const name = str(p.name);
      return name != null ? { name, durationMin: num(p.durationMin), exercises: num(p.exercises), sets: num(p.sets) } : null;
    }
    case 'record': {
      const exerciseId = str(p.exerciseId);
      return exerciseId ? { exerciseId, weightKg: num(p.weightKg), reps: num(p.reps) } : null;
    }
    case 'achievement': {
      const achievementId = str(p.achievementId);
      return achievementId ? { achievementId } : null;
    }
    case 'streak': {
      const days = num(p.days);
      return days != null ? { days } : null;
    }
    default:
      return null;
  }
}

export interface FeedItem {
  eventId: string;
  userId: string;
  handle: string;
  displayName: string;
  kind: ActivityKind;
  payload: ActivityPayload;
  occurredAt: string;
  supportCount: number;
  supportedByMe: boolean;
  mine: boolean;
}

/** Optimistic Support toggle on one feed item. */
export function toggleSupport(items: readonly FeedItem[], eventId: string, on: boolean): FeedItem[] {
  return items.map((i) =>
    i.eventId !== eventId || i.mine || i.supportedByMe === on ? i : { ...i, supportedByMe: on, supportCount: Math.max(0, i.supportCount + (on ? 1 : -1)) },
  );
}

// --- Server answers -------------------------------------------------------

export type RequestResult = 'sent' | 'accepted' | 'already' | 'not_found' | 'self' | 'no_profile' | 'limit' | 'suspended';
export type ShareResult = 'shared' | 'duplicate' | 'sharing_off' | 'invalid' | 'limit' | 'suspended';
export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'other';
export const REPORT_REASONS: readonly ReportReason[] = ['spam', 'harassment', 'inappropriate', 'other'];

const REQUEST_RESULTS: readonly RequestResult[] = ['sent', 'accepted', 'already', 'not_found', 'self', 'no_profile', 'limit', 'suspended'];
const SHARE_RESULTS: readonly ShareResult[] = ['shared', 'duplicate', 'sharing_off', 'invalid', 'limit', 'suspended'];

export function asRequestResult(v: unknown): RequestResult | null {
  return REQUEST_RESULTS.includes(v as RequestResult) ? (v as RequestResult) : null;
}
export function asShareResult(v: unknown): ShareResult | null {
  return SHARE_RESULTS.includes(v as ShareResult) ? (v as ShareResult) : null;
}

/** Postgres unique violation on the handle → "handle taken". */
export function isHandleTaken(code: string | undefined): boolean {
  return code === '23505';
}

// --- News (in-app, no push) ----------------------------------------------

/** Supports already seen per own post (event id → count), kept on the device. */
export type SeenSupports = Readonly<Record<string, number>>;

/** New supports on your own posts since you last looked. */
export function newSupports(feed: readonly FeedItem[], seen: SeenSupports): number {
  let n = 0;
  for (const i of feed) if (i.mine) n += Math.max(0, i.supportCount - (seen[i.eventId] ?? 0));
  return n;
}

/** Marks every own post's current count as seen. */
export function seenFromFeed(feed: readonly FeedItem[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of feed) if (i.mine) out[i.eventId] = i.supportCount;
  return out;
}

// --- Friendly Rivalry ------------------------------------------------------

/** Rep band used to compare records (same rule as the server): 1-5, 6-12, 13-30. */
export function rivalryBand(reps: number | undefined | null): 1 | 2 | 3 | null {
  if (reps == null || !Number.isInteger(reps) || reps < 1) return null;
  if (reps <= 5) return 1;
  if (reps <= 12) return 2;
  if (reps <= 30) return 3;
  return null;
}

/** Epley estimated one-rep max, only to compare records within one rep band. */
export function estimatedMax(weightKg: number, reps: number): number {
  return weightKg * (1 + reps / 30);
}

/**
 * Friends' record posts that one of your own posted records beats (same exercise, same rep band,
 * higher estimated max), for friends who also have Friendly Rivalry on. Returns their event ids.
 * The server checks the same rule again before anything is sent.
 */
export function rivalryChances(feed: readonly FeedItem[], targets: ReadonlySet<string>): Set<string> {
  const best = new Map<string, number>();
  for (const i of feed) {
    if (!i.mine || i.kind !== 'record') continue;
    const r = i.payload as RecordActivity;
    const band = rivalryBand(r.reps);
    if (r.weightKg == null || !(r.weightKg > 0) || band == null || r.reps == null) continue;
    const key = `${r.exerciseId}|${band}`;
    best.set(key, Math.max(best.get(key) ?? 0, estimatedMax(r.weightKg, r.reps)));
  }
  const out = new Set<string>();
  for (const i of feed) {
    if (i.mine || i.kind !== 'record' || !targets.has(i.userId)) continue;
    const r = i.payload as RecordActivity;
    const band = rivalryBand(r.reps);
    if (r.weightKg == null || !(r.weightKg > 0) || band == null || r.reps == null) continue;
    const mine = best.get(`${r.exerciseId}|${band}`);
    if (mine != null && mine > estimatedMax(r.weightKg, r.reps)) out.add(i.eventId);
  }
  return out;
}

export type RivalryResult = 'sent' | 'not_allowed' | 'not_comparable' | 'limit' | 'invalid';
const RIVALRY_RESULTS: readonly RivalryResult[] = ['sent', 'not_allowed', 'not_comparable', 'limit', 'invalid'];
export function asRivalryResult(v: unknown): RivalryResult | null {
  return RIVALRY_RESULTS.includes(v as RivalryResult) ? (v as RivalryResult) : null;
}

export interface RivalryItem {
  id: string;
  direction: 'received' | 'sent';
  /** The other person. */
  userId: string;
  handle: string;
  displayName: string;
  exerciseId: string;
  senderWeightKg: number;
  senderReps: number;
  recipientWeightKg: number;
  recipientReps: number;
  phraseId: string;
  seen: boolean;
  createdAt: string;
}

/** Unseen teases you received. */
export function unseenRivalries(list: readonly RivalryItem[]): number {
  return list.filter((r) => r.direction === 'received' && !r.seen).length;
}
