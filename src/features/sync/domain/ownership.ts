/**
 * Decides whether this device's local data may be pushed to the signed-in
 * account. Local data is claimed by the first account that syncs it; it is
 * never uploaded into a different account afterwards (privacy: a shared or
 * second-hand phone must not leak one person's workouts into another's).
 */
export type SyncDecision =
  | { kind: 'skip'; reason: 'notConfigured' | 'signedOut' | 'noConsent' }
  | { kind: 'claimAndPush' }
  | { kind: 'push' }
  | { kind: 'blocked'; reason: 'ownerMismatch' };

export function decideSync(input: {
  configured: boolean;
  userId: string | null;
  localOwnerId: string | null;
  cloudConsent: boolean;
}): SyncDecision {
  if (!input.configured) return { kind: 'skip', reason: 'notConfigured' };
  if (!input.userId) return { kind: 'skip', reason: 'signedOut' };
  if (!input.cloudConsent) return { kind: 'skip', reason: 'noConsent' };
  if (input.localOwnerId == null) return { kind: 'claimAndPush' };
  if (input.localOwnerId === input.userId) return { kind: 'push' };
  return { kind: 'blocked', reason: 'ownerMismatch' };
}
