-- Fitgymness — routines (workout templates) and session → routine link.
-- Mirrors on-device SQLite migration 3.

create table public.routines (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index routines_user_server_updated_idx on public.routines (user_id, server_updated_at);

create table public.routine_exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id uuid not null,
  exercise_id text not null check (exercise_id ~ '^[a-z0-9_]{1,64}$'),
  position integer not null check (position >= 0),
  target_sets integer not null check (target_sets between 1 and 10),
  rep_min integer check (rep_min is null or rep_min between 1 and 100),
  rep_max integer check (rep_max is null or rep_max between 1 and 100),
  rest_seconds integer check (rest_seconds is null or rest_seconds between 15 and 600),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  check (rep_min is null or rep_max is null or rep_min <= rep_max),
  foreign key (routine_id, user_id) references public.routines (id, user_id) on delete cascade
);
create index routine_exercises_routine_idx on public.routine_exercises (routine_id, position);
create index routine_exercises_user_server_updated_idx on public.routine_exercises (user_id, server_updated_at);

-- A session may come from one of the user's own routines (never someone else's).
-- Routines are soft-deleted, so the link survives deleting a routine.
alter table public.workout_sessions add column routine_id uuid;
alter table public.workout_sessions
  add constraint workout_sessions_routine_fk foreign key (routine_id, user_id)
  references public.routines (id, user_id) on delete cascade;

do $$
declare t text;
begin
  foreach t in array array['routines', 'routine_exercises'] loop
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
