import { supabase } from '@/lib/supabase';

import { entitlementFromRow, type Entitlement } from '../domain/plans';

/**
 * Reads the signed-in user's own entitlement (RLS: read own only; clients can never write it).
 * Returns null when signed out, offline, without a row (= Free) or before the server table exists.
 */
export async function fetchOwnEntitlement(): Promise<Entitlement | null> {
  if (!supabase) return null;
  try {
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) return null;
    const { data, error } = await supabase.from('subscription_entitlements').select('plan, status, expires_at, will_renew').maybeSingle();
    if (error) return null;
    return entitlementFromRow(data as Record<string, unknown> | null);
  } catch {
    return null;
  }
}
