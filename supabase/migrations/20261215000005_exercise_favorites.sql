-- Favorite exercises (exercise library v1). Owner-only, synced like every other user table.
-- No unique (user_id, exercise_id): two offline devices may each favorite the same exercise;
-- clients dedupe by exercise_id and un-favoriting soft-deletes every live row for it.
create table public.exercise_favorites (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id text not null check (exercise_id ~ '^[a-z0-9_]{1,64}$'),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);
create index exercise_favorites_user_exercise_idx on public.exercise_favorites (user_id, exercise_id);
create index exercise_favorites_user_server_updated_idx on public.exercise_favorites (user_id, server_updated_at);

create trigger exercise_favorites_skip_stale before update on public.exercise_favorites
  for each row execute function public.skip_stale_update();
create trigger exercise_favorites_server_updated_at before insert or update on public.exercise_favorites
  for each row execute function public.set_server_updated_at();

alter table public.exercise_favorites enable row level security;
create policy "exercise_favorites: read own" on public.exercise_favorites for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "exercise_favorites: insert own" on public.exercise_favorites for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "exercise_favorites: update own" on public.exercise_favorites for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "exercise_favorites: delete own" on public.exercise_favorites for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.exercise_favorites from anon;
