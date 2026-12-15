/** Seconds added by the "+15 s" button. */
export const REST_ADD_SECONDS = 15;
/** Bounds for any single rest period (matches settings: 15 s – 10 min, plus a few extensions). */
export const REST_MIN_SECONDS = 5;
export const REST_MAX_SECONDS = 30 * 60;

export interface RestState {
  /** Epoch ms when rest ends; null when no rest is running. */
  endsAt: number | null;
  /** Workout the rest belongs to, so a stale timer never leaks into another session. */
  sessionId: string | null;
}

export const NO_REST: RestState = { endsAt: null, sessionId: null };

function clampSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return REST_MIN_SECONDS;
  return Math.min(REST_MAX_SECONDS, Math.max(REST_MIN_SECONDS, Math.round(seconds)));
}

export function startRest(sessionId: string, seconds: number, now: number): RestState {
  return { endsAt: now + clampSeconds(seconds) * 1000, sessionId };
}

/** Extends a running rest (or starts one from now if it already ended), capped at the max. */
export function extendRest(state: RestState, now: number, seconds = REST_ADD_SECONDS): RestState {
  if (state.endsAt == null || state.sessionId == null) return state;
  const base = Math.max(state.endsAt, now);
  return { ...state, endsAt: Math.min(base + seconds * 1000, now + REST_MAX_SECONDS * 1000) };
}

/** Whole seconds left (rounded up), 0 when finished or idle. */
export function restRemainingSeconds(state: RestState, now: number): number {
  if (state.endsAt == null) return 0;
  return Math.max(0, Math.ceil((state.endsAt - now) / 1000));
}

/** Rest for `sessionId` that is still running; anything else counts as no rest. */
export function activeRestFor(state: RestState, sessionId: string | null | undefined, now: number): RestState {
  if (!sessionId || state.sessionId !== sessionId || state.endsAt == null || state.endsAt <= now) return NO_REST;
  return state;
}

/**
 * Delay for the OS notification. Null when the rest is idle or ends in under a
 * second (too late to schedule usefully; the in-app timer covers it).
 */
export function notificationDelaySeconds(state: RestState, now: number): number | null {
  if (state.endsAt == null) return null;
  const ms = state.endsAt - now;
  if (ms < 1000) return null;
  return Math.round(ms / 1000);
}
