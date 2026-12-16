-- Custom habits and the days they were done. Owner-only, synced like every other user table.
-- Mirrors SQLite migration 14 and src/features/habits/domain/habits.ts.
-- No unique (habit_id, log_date): two offline devices may each check the same day; clients
-- dedupe and un-checking soft-deletes every live row for it.
create table public.habits (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  icon text not null check (icon ~ '^[a-z0-9-]{1,40}$'),
  -- Planned weekdays, bit 0 = Monday … bit 6 = Sunday; at least one day.
  weekdays smallint not null check (weekdays between 1 and 127),
  paused boolean not null default false,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index habits_user_server_updated_idx on public.habits (user_id, server_updated_at);

create table public.habit_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  log_date date not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  -- A log can only point at one of the user's own habits.
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create index habit_logs_habit_date_idx on public.habit_logs (habit_id, log_date);
create index habit_logs_user_server_updated_idx on public.habit_logs (user_id, server_updated_at);

do $$
declare t text;
begin
  foreach t in array array['habits', 'habit_logs'] loop
    execute format('create trigger %1$s_skip_stale before update on public.%1$I for each row execute function public.skip_stale_update()', t);
    execute format('create trigger %1$s_server_updated_at before insert or update on public.%1$I for each row execute function public.set_server_updated_at()', t);
    execute format('alter table public.%1$I enable row level security', t);
    execute format('create policy "%1$s: read own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: insert own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: update own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: delete own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%1$I from anon', t);
  end loop;
end;
$$;
