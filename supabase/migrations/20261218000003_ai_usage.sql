-- AI usage ledger (FITGYMNESS_MASTER §7.4) for the AI coach (Phase 2).
-- One row per AI request. The id is the client-generated request id, so a retried request
-- is never charged twice. The ONLY writer is the coach Edge Function (service role);
-- clients can read their own rows (to show "messages left") and never write them.
-- No message text is stored here: only counts, model and token usage.
create table public.ai_usage_records (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null check (feature in ('coach')),
  status text not null default 'pending' check (status in ('pending', 'ok', 'error', 'rejected')),
  -- true = development mock (no AI provider key configured); never counted against real quotas.
  simulated boolean not null,
  provider text check (provider is null or char_length(provider) between 1 and 40),
  model text check (model is null or char_length(model) between 1 and 80),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_usage_records_user_feature_created_idx on public.ai_usage_records (user_id, feature, created_at desc);

alter table public.ai_usage_records enable row level security;
create policy "ai_usage_records: read own" on public.ai_usage_records for select to authenticated using ((select auth.uid()) = user_id);
-- No insert / update / delete policies: only the service role (Edge Function) writes.
revoke all on public.ai_usage_records from anon;
revoke insert, update, delete, truncate on public.ai_usage_records from authenticated;

-- Atomic quota check + reservation. A per-user advisory lock serialises concurrent requests,
-- so two messages sent at once can never both pass the last free slot.
-- Counts pending + ok rows of the same mode (simulated or real) in the current UTC day / month.
-- Returns: reserved | duplicate | over_daily | over_monthly, with the counts after the decision.
create function public.reserve_ai_usage(
  p_request_id uuid,
  p_user_id uuid,
  p_feature text,
  p_simulated boolean,
  p_daily_limit integer,
  p_monthly_limit integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_today integer;
  v_month integer;
begin
  perform pg_advisory_xact_lock(hashtext('ai_usage:' || p_user_id::text));

  if exists (select 1 from public.ai_usage_records where id = p_request_id) then
    return jsonb_build_object('result', 'duplicate');
  end if;

  select
    count(*) filter (where created_at >= v_day_start),
    count(*)
  into v_today, v_month
  from public.ai_usage_records
  where user_id = p_user_id and feature = p_feature and simulated = p_simulated
    and status in ('pending', 'ok') and created_at >= v_month_start;

  if v_month >= p_monthly_limit then
    return jsonb_build_object('result', 'over_monthly', 'used_today', v_today, 'used_month', v_month);
  end if;
  if v_today >= p_daily_limit then
    return jsonb_build_object('result', 'over_daily', 'used_today', v_today, 'used_month', v_month);
  end if;

  insert into public.ai_usage_records (id, user_id, feature, status, simulated)
  values (p_request_id, p_user_id, p_feature, 'pending', p_simulated);

  return jsonb_build_object('result', 'reserved', 'used_today', v_today + 1, 'used_month', v_month + 1);
end;
$$;

revoke all on function public.reserve_ai_usage(uuid, uuid, text, boolean, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, uuid, text, boolean, integer, integer) to service_role;
