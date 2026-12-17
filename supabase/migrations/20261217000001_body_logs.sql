-- Body log: optional bodyweight (kg) and circumferences (cm), one entry per local date.
-- Owner-only, synced like every other user table. Mirrors SQLite migration 18 and
-- src/features/body/domain/body.ts. Sensitive data: never logged, never read by workflows.
-- Synced only after a SEPARATE explicit consent ('body_log_sync') on top of the general cloud
-- consent; withdrawing it deletes the owner's rows (delete policy below).
-- No unique (user_id, log_date): two offline devices may each log the same date; clients keep
-- the most recently updated one and deleting a date soft-deletes every live row for it.
alter table public.consents drop constraint consents_consent_type_check;
alter table public.consents add constraint consents_consent_type_check
  check (consent_type in ('terms', 'privacy_policy', 'health_data_processing', 'ai_processing', 'marketing', 'body_metrics_sync', 'body_log_sync'));

create table public.body_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  weight_kg numeric(5, 2) check (weight_kg between 20 and 400),
  waist_cm numeric(4, 1) check (waist_cm between 10 and 300),
  hip_cm numeric(4, 1) check (hip_cm between 10 and 300),
  chest_cm numeric(4, 1) check (chest_cm between 10 and 300),
  arm_cm numeric(4, 1) check (arm_cm between 10 and 300),
  thigh_cm numeric(4, 1) check (thigh_cm between 10 and 300),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  constraint body_logs_some_value check (coalesce(weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm) is not null)
);
create index body_logs_user_date_idx on public.body_logs (user_id, log_date);
create index body_logs_user_server_updated_idx on public.body_logs (user_id, server_updated_at);

create trigger body_logs_skip_stale before update on public.body_logs
  for each row execute function public.skip_stale_update();
create trigger body_logs_server_updated_at before insert or update on public.body_logs
  for each row execute function public.set_server_updated_at();

alter table public.body_logs enable row level security;
create policy "body_logs: read own" on public.body_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "body_logs: insert own" on public.body_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "body_logs: update own" on public.body_logs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "body_logs: delete own" on public.body_logs for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.body_logs from anon;
