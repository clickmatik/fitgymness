-- Applies one RevenueCat webhook event atomically (called only by the revenuecat-webhook Edge
-- Function with the service role). Idempotent by event id, ignores events older than the last one
-- applied (retries can arrive late), and only touches a real auth user among the candidate ids.
-- Returns 'ok' | 'duplicate' | 'no_user' | 'stale'. The decision of WHAT to write is made in
-- supabase/functions/_shared/revenuecat.ts (unit-tested).
alter table public.subscription_entitlements add column last_event_at timestamptz;

create function public.apply_revenuecat_event(p_event_id text, p_event_type text, p_user_ids uuid[], p_mode text, p_values jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_at timestamptz := (p_values ->> 'last_event_at')::timestamptz;
  v_prev timestamptz;
begin
  if p_mode not in ('upsert', 'patch') then
    raise exception 'unknown mode %', p_mode;
  end if;
  select u.id into v_user
    from unnest(p_user_ids) with ordinality as t(id, ord)
    join auth.users u on u.id = t.id
    order by t.ord
    limit 1;
  insert into public.revenuecat_events (event_id, user_id, event_type) values (p_event_id, v_user, p_event_type)
    on conflict (event_id) do nothing;
  if not found then
    return 'duplicate';
  end if;
  if v_user is null then
    return 'no_user';
  end if;
  select e.last_event_at into v_prev from public.subscription_entitlements e where e.user_id = v_user for update;
  if v_prev is not null and v_at < v_prev then
    return 'stale';
  end if;
  if p_mode = 'upsert' then
    insert into public.subscription_entitlements as e (user_id, plan, status, product_id, store, period, expires_at, will_renew, last_event_at)
    values (v_user, p_values ->> 'plan', p_values ->> 'status', p_values ->> 'product_id', p_values ->> 'store', p_values ->> 'period',
            (p_values ->> 'expires_at')::timestamptz, coalesce((p_values ->> 'will_renew')::boolean, false), v_at)
    on conflict (user_id) do update set
      plan = excluded.plan, status = excluded.status, product_id = excluded.product_id, store = excluded.store, period = excluded.period,
      expires_at = excluded.expires_at, will_renew = excluded.will_renew, last_event_at = excluded.last_event_at, updated_at = now();
  else
    insert into public.subscription_entitlements as e (user_id, plan, status, expires_at, will_renew, last_event_at)
    values (v_user, coalesce(p_values ->> 'plan', 'free'), coalesce(p_values ->> 'status', 'expired'),
            (p_values ->> 'expires_at')::timestamptz, coalesce((p_values ->> 'will_renew')::boolean, false), v_at)
    on conflict (user_id) do update set
      plan = case when p_values ? 'plan' then p_values ->> 'plan' else e.plan end,
      status = case when p_values ? 'status' then p_values ->> 'status' else e.status end,
      expires_at = case when p_values ? 'expires_at' then (p_values ->> 'expires_at')::timestamptz else e.expires_at end,
      will_renew = case when p_values ? 'will_renew' then (p_values ->> 'will_renew')::boolean else e.will_renew end,
      last_event_at = v_at,
      updated_at = now();
  end if;
  return 'ok';
end;
$$;

revoke execute on function public.apply_revenuecat_event(text, text, uuid[], text, jsonb) from public, anon, authenticated;
grant execute on function public.apply_revenuecat_event(text, text, uuid[], text, jsonb) to service_role;
