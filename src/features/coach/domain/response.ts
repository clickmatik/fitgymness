/** Interprets the coach-chat Edge Function response. Pure: anything unexpected is an error. */
import { parseProposal, type CoachProposal } from './proposal';

export type CoachPlanName = 'free' | 'pro';

export interface CoachRemaining {
  today: number;
  month: number;
}

export type CoachErrorKind =
  | 'notConfigured' // no Supabase in this build
  | 'signedOut'
  | 'noConsent'
  | 'quotaDaily'
  | 'quotaMonthly'
  | 'notDeployed' // function not deployed on the server yet
  | 'unavailable' // AI provider or server failed
  | 'offline'
  | 'invalid';

export type CoachOutcome =
  | { ok: true; reply: string; simulated: boolean; plan: CoachPlanName; remaining: CoachRemaining | null; proposal: CoachProposal | null }
  | { ok: false; error: CoachErrorKind; plan?: CoachPlanName; remaining?: CoachRemaining | null };

function parseRemaining(v: unknown): CoachRemaining | null {
  if (!v || typeof v !== 'object') return null;
  const { today, month } = v as Record<string, unknown>;
  if (typeof today !== 'number' || typeof month !== 'number' || today < 0 || month < 0) return null;
  return { today: Math.floor(today), month: Math.floor(month) };
}

const planOf = (v: unknown): CoachPlanName => (v === 'pro' ? 'pro' : 'free');

const ANY_EXERCISE = () => true;

/** Maps an HTTP status + JSON body to an outcome. `knownExercise` filters proposal exercises. */
export function coachOutcome(status: number, body: unknown, knownExercise: (id: string) => boolean = ANY_EXERCISE): CoachOutcome {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (status === 200) {
    if (typeof b.reply !== 'string' || !b.reply.trim()) return { ok: false, error: 'invalid' };
    return { ok: true, reply: b.reply.trim(), simulated: b.simulated === true, plan: planOf(b.plan), remaining: parseRemaining(b.remaining), proposal: parseProposal(b.proposal, knownExercise) };
  }
  if (status === 401) return { ok: false, error: 'signedOut' };
  if (status === 403 && b.error === 'no_consent') return { ok: false, error: 'noConsent' };
  if (status === 404) return { ok: false, error: 'notDeployed' };
  if (status === 429) return { ok: false, error: b.error === 'over_monthly' ? 'quotaMonthly' : 'quotaDaily', plan: planOf(b.plan), remaining: parseRemaining(b.remaining) };
  if (status === 400 || status === 409) return { ok: false, error: 'invalid' };
  return { ok: false, error: 'unavailable' };
}
