-- Fitgymness — core schema (Phase 1)
-- Profiles, training preferences, consents and workout logging, all protected
-- by Row Level Security: every row belongs to exactly one auth user.
--
-- Conventions (FITGYMNESS_MASTER §7.3, §7.5):
-- * UUID primary keys generated on the device (stable across sync retries).
-- * `updated_at` is the client's edit time, used for last-writer-wins.
-- * `server_updated_at` is set by the server, used later as the pull cursor.
-- * Soft deletes (`deleted_at`) so deletions sync like any other change.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_server_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;

-- Last-writer-wins: ignore an update whose client timestamp is older than the
-- stored one. Makes retried / out-of-order sync uploads harmless.
create or replace function public.skip_stale_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at < old.updated_at then
    return null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  -- Needed for adult eligibility and (later) the nutrition calculator.
  birth_date date check (birth_date is null or birth_date >= date '1900-01-01'),
  language text not null default 'es' check (language in ('es', 'en')),
  weight_unit text not null default 'kg' check (weight_unit in ('kg', 'lb')),
  wellbeing_mode boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  server_updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per user. Created automatically on sign-up.';

-- Initial commercial release is adults-only (FITGYMNESS_MASTER §5.1).
create or replace function public.enforce_adult_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.birth_date is not null and new.birth_date > (current_date - interval '18 years')::date then
    raise exception 'Fitgymness accounts require users aged 18 or over'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger profiles_enforce_adult
  before insert or update of birth_date on public.profiles
  for each row execute function public.enforce_adult_profile();

create trigger profiles_skip_stale
  before update on public.profiles
  for each row execute function public.skip_stale_update();

create trigger profiles_server_updated_at
  before insert or update on public.profiles
  for each row execute function public.set_server_updated_at();

-- Create the profile row when an auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Training preferences (onboarding answers, editable later)
-- ---------------------------------------------------------------------------

create table public.training_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  goals text[] not null default '{}',
  experience text check (experience in ('beginner', 'intermediate', 'advanced')),
  weekly_days smallint check (weekly_days between 1 and 7),
  session_minutes smallint check (session_minutes between 10 and 240),
  location text check (location in ('gym', 'home', 'outdoor', 'mixed')),
  equipment text[] not null default '{}',
  -- User-declared, free text. Never interpreted as a diagnosis.
  limitations text not null default '' check (char_length(limitations) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  constraint goals_allowed check (goals <@ array['strength', 'muscle', 'endurance', 'health', 'weight_management', 'mobility']::text[])
);

create trigger training_preferences_skip_stale
  before update on public.training_preferences
  for each row execute function public.skip_stale_update();
create trigger training_preferences_server_updated_at
  before insert or update on public.training_preferences
  for each row execute function public.set_server_updated_at();

-- ---------------------------------------------------------------------------
-- Consents (append-only audit trail; latest row per type wins)
-- ---------------------------------------------------------------------------

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  consent_type text not null check (consent_type in ('terms', 'privacy_policy', 'health_data_processing', 'ai_processing', 'marketing')),
  granted boolean not null,
  document_version text not null check (char_length(document_version) between 1 and 32),
  created_at timestamptz not null default now()
);
create index consents_user_type_idx on public.consents (user_id, consent_type, created_at desc);

-- ---------------------------------------------------------------------------
-- Workouts (mirror of the on-device SQLite schema, plus user_id)
-- ---------------------------------------------------------------------------

create table public.workout_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  status text not null check (status in ('active', 'completed', 'discarded')),
  started_at timestamptz not null,
  ended_at timestamptz,
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  -- Target for the composite foreign keys below (keeps children owned by the same user).
  unique (id, user_id),
  check (ended_at is null or ended_at >= started_at)
);
create index workout_sessions_user_started_idx on public.workout_sessions (user_id, started_at desc);
create index workout_sessions_user_server_updated_idx on public.workout_sessions (user_id, server_updated_at);

create table public.workout_exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid not null,
  exercise_id text not null check (exercise_id ~ '^[a-z0-9_]{1,64}$'),
  position integer not null check (position >= 0),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);
create index workout_exercises_session_idx on public.workout_exercises (session_id, position);
create index workout_exercises_user_exercise_idx on public.workout_exercises (user_id, exercise_id);
create index workout_exercises_user_server_updated_idx on public.workout_exercises (user_id, server_updated_at);

create table public.workout_sets (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_exercise_id uuid not null,
  position integer not null check (position >= 0),
  set_type text not null check (set_type in ('warmup', 'working', 'drop', 'failure')),
  weight_kg numeric(7, 3) check (weight_kg is null or weight_kg between 0 and 2000),
  reps integer check (reps is null or reps between 0 and 1000),
  duration_seconds integer check (duration_seconds is null or duration_seconds between 0 and 86400),
  distance_meters numeric(10, 2) check (distance_meters is null or distance_meters between 0 and 1000000),
  rir numeric(3, 1) check (rir is null or rir between 0 and 10),
  rpe numeric(3, 1) check (rpe is null or rpe between 1 and 10),
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  foreign key (workout_exercise_id, user_id) references public.workout_exercises (id, user_id) on delete cascade
);
create index workout_sets_exercise_idx on public.workout_sets (workout_exercise_id, position);
create index workout_sets_user_server_updated_idx on public.workout_sets (user_id, server_updated_at);

do $$
declare t text;
begin
  foreach t in array array['workout_sessions', 'workout_exercises', 'workout_sets'] loop
    execute format('create trigger %1$s_skip_stale before update on public.%1$I for each row execute function public.skip_stale_update()', t);
    execute format('create trigger %1$s_server_updated_at before insert or update on public.%1$I for each row execute function public.set_server_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.training_preferences enable row level security;
alter table public.consents enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

-- Profiles: read/update own row only. Rows are created by the sign-up trigger
-- and removed by account deletion, so clients get no insert/delete.
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "training_preferences: read own" on public.training_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "training_preferences: insert own" on public.training_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "training_preferences: update own" on public.training_preferences
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Consents are an audit trail: insert and read, never edit or delete.
create policy "consents: read own" on public.consents
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "consents: insert own" on public.consents
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Workouts: full ownership. Deletes are soft (via update) but hard delete of
-- one's own rows is allowed for data hygiene.
do $$
declare t text;
begin
  foreach t in array array['workout_sessions', 'workout_exercises', 'workout_sets'] loop
    execute format('create policy "%1$s: read own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: insert own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: update own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: delete own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;

-- Anonymous (not signed-in) clients get nothing at all.
revoke all on public.profiles, public.training_preferences, public.consents,
  public.workout_sessions, public.workout_exercises, public.workout_sets from anon;

-- ---------------------------------------------------------------------------
-- Account deletion (GDPR right to erasure)
-- ---------------------------------------------------------------------------

-- Deletes the calling user's auth account; every table above cascades.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
