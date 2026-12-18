/**
 * Free / Pro plans (FITGYMNESS_MASTER §6). Pure: no React, no network.
 *
 * Which features are Pro comes from the master doc. Which of them are actually
 * LOCKED today is a separate list (`LOCKED_PRO_FEATURES`): features that already
 * exist and are free stay free until the founder decides to lock them before launch.
 */
export type Plan = 'free' | 'pro';

export type ProFeature =
  | 'aiMealPhoto'
  | 'aiTextVoiceLogging'
  | 'aiCoach'
  | 'adaptivePlanning'
  | 'advancedProgression'
  | 'generatedMealPlans'
  | 'budgetShopping'
  | 'advancedRecipes'
  | 'pantry'
  | 'advancedAnalytics'
  | 'reports'
  | 'extraCustomisation';

/** Every Pro feature, in the order the subscription screen lists them. */
export const PRO_FEATURES: readonly ProFeature[] = [
  'aiMealPhoto',
  'aiTextVoiceLogging',
  'aiCoach',
  'adaptivePlanning',
  'advancedProgression',
  'generatedMealPlans',
  'budgetShopping',
  'advancedRecipes',
  'pantry',
  'advancedAnalytics',
  'reports',
  'extraCustomisation',
];

/** What stays free forever (listed on the subscription screen). */
export const FREE_FEATURES = ['workoutLogging', 'routines', 'library', 'restTimer', 'records', 'foodLogging', 'calculator', 'barcode', 'basicRecipes', 'basicStats', 'hydration', 'habits'] as const;
export type FreeFeature = (typeof FREE_FEATURES)[number];

/**
 * Pro features locked right now. Only features that do not exist yet are listed,
 * so no free user loses anything. Add an existing feature here only with the founder's OK.
 */
export const LOCKED_PRO_FEATURES: ReadonlySet<ProFeature> = new Set<ProFeature>(['aiMealPhoto', 'aiTextVoiceLogging', 'aiCoach', 'adaptivePlanning', 'generatedMealPlans', 'budgetShopping']);

export type EntitlementStatus = 'active' | 'grace_period' | 'billing_issue' | 'cancelled' | 'expired';

/** Mirror of a `subscription_entitlements` row (written only by the server). */
export interface Entitlement {
  plan: Plan;
  status: EntitlementStatus;
  /** ISO time; null = no end (e.g. promotional lifetime). */
  expiresAt: string | null;
  willRenew: boolean;
}

/**
 * The plan the user has right now. Pro counts while active, in the store's grace period,
 * with a billing issue (stores keep access while retrying) or cancelled but not yet expired.
 */
export function activePlan(entitlement: Entitlement | null, nowIso: string): Plan {
  if (!entitlement || entitlement.plan !== 'pro' || entitlement.status === 'expired') return 'free';
  if (entitlement.expiresAt != null && entitlement.expiresAt <= nowIso) return 'free';
  return 'pro';
}

export function canUse(feature: ProFeature, plan: Plan): boolean {
  return plan === 'pro' || !LOCKED_PRO_FEATURES.has(feature);
}

/** Saving of the annual plan against 12 monthly payments, as a whole percentage (rounded down: never overstated). */
export function annualSavingPercent(monthly: number, annual: number): number {
  if (!(monthly > 0) || !(annual > 0)) return 0;
  const full = monthly * 12;
  return annual >= full ? 0 : Math.floor(((full - annual) / full) * 100);
}

/** Annual price per month, rounded to cents (shown as "≈ 4,17 €/mes"). */
export function annualPerMonth(annual: number): number {
  return Math.round((annual / 12) * 100) / 100;
}

/** Parses a `subscription_entitlements` row from the server; anything unexpected is treated as no entitlement. */
export function entitlementFromRow(row: Record<string, unknown> | null | undefined): Entitlement | null {
  if (!row) return null;
  const plan = row.plan === 'pro' ? 'pro' : row.plan === 'free' ? 'free' : null;
  const statuses: readonly EntitlementStatus[] = ['active', 'grace_period', 'billing_issue', 'cancelled', 'expired'];
  const status = statuses.includes(row.status as EntitlementStatus) ? (row.status as EntitlementStatus) : null;
  if (!plan || !status) return null;
  const expiresAt = typeof row.expires_at === 'string' && !Number.isNaN(Date.parse(row.expires_at)) ? new Date(row.expires_at).toISOString() : null;
  if (row.expires_at != null && expiresAt == null) return null;
  return { plan, status, expiresAt, willRenew: row.will_renew === true };
}
