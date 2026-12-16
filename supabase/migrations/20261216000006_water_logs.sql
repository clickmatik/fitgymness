-- Water intake (hydration). One row per drink on the user's local calendar day.
-- Owner-only and synced like every other user table. Mirrors SQLite migration 13 and
-- src/features/hydration/domain/hydration.ts. Optional daily goal lives with the preferences.
create table public.water_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  amount_ml integer not null check (amount_ml between 1 and 3000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);
create index water_logs_user_date_idx on public.water_logs (user_id, log_date);
create index water_logs_user_server_updated_idx on public.water_logs (user_id, server_updated_at);

create trigger water_logs_skip_stale before update on public.water_logs
  for each row execute function public.skip_stale_update();
create trigger water_logs_server_updated_at before insert or update on public.water_logs
  for each row execute function public.set_server_updated_at();

alter table public.water_logs enable row level security;
create policy "water_logs: read own" on public.water_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "water_logs: insert own" on public.water_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "water_logs: update own" on public.water_logs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "water_logs: delete own" on public.water_logs for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.water_logs from anon;

-- Optional daily water goal (ml); null = no goal. Older app versions ignore it.
alter table public.training_preferences
  add column water_goal_ml integer check (water_goal_ml between 500 and 6000);
