-- Exercises the user creates (exercise library v1). Owner-only, synced like every other user table.
-- In workouts and routines they are referenced as 'custom_' || replace(id::text, '-', '').
-- Deletion is a soft delete (deleted_at) so past workouts keep the exercise name.
create table public.custom_exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  primary_muscle text not null check (primary_muscle in (
    'chest', 'back', 'lats', 'traps', 'shoulders', 'biceps', 'triceps', 'forearms', 'core',
    'glutes', 'quads', 'hamstrings', 'calves', 'adductors', 'full_body', 'cardio')),
  equipment text not null check (equipment in (
    'barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'smith_machine', 'cardio_machine', 'none')),
  movement text not null check (movement in (
    'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'squat', 'hinge', 'lunge', 'isolation', 'carry', 'core', 'cardio')),
  tracking text not null check (tracking in ('weight_reps', 'bodyweight_reps', 'duration', 'distance_duration')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);
create index custom_exercises_user_server_updated_idx on public.custom_exercises (user_id, server_updated_at);

create trigger custom_exercises_skip_stale before update on public.custom_exercises
  for each row execute function public.skip_stale_update();
create trigger custom_exercises_server_updated_at before insert or update on public.custom_exercises
  for each row execute function public.set_server_updated_at();

alter table public.custom_exercises enable row level security;
create policy "custom_exercises: read own" on public.custom_exercises for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "custom_exercises: insert own" on public.custom_exercises for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "custom_exercises: update own" on public.custom_exercises for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "custom_exercises: delete own" on public.custom_exercises for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.custom_exercises from anon;
