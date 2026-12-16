-- Sleep log: one night per wake-up date (local). Owner-only, synced like every other user table.
-- Mirrors SQLite migration 15 and src/features/sleep/domain/sleep.ts.
-- No unique (user_id, night_date): two offline devices may each log the same night; clients keep
-- the most recently updated one and deleting a night soft-deletes every live row for it.
create table public.sleep_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  night_date date not null,
  -- Minutes after midnight on the local clock, as typed.
  bed_minutes smallint not null check (bed_minutes between 0 and 1439),
  wake_minutes smallint not null check (wake_minutes between 0 and 1439),
  -- The user's own feeling, 1 (very bad) to 5 (very good); null = not said.
  quality smallint check (quality between 1 and 5),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);
create index sleep_logs_user_night_idx on public.sleep_logs (user_id, night_date);
create index sleep_logs_user_server_updated_idx on public.sleep_logs (user_id, server_updated_at);

create trigger sleep_logs_skip_stale before update on public.sleep_logs
  for each row execute function public.skip_stale_update();
create trigger sleep_logs_server_updated_at before insert or update on public.sleep_logs
  for each row execute function public.set_server_updated_at();

alter table public.sleep_logs enable row level security;
create policy "sleep_logs: read own" on public.sleep_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "sleep_logs: insert own" on public.sleep_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "sleep_logs: update own" on public.sleep_logs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "sleep_logs: delete own" on public.sleep_logs for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.sleep_logs from anon;
