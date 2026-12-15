-- Fitgymness — nutrition diary (manual entries). Mirrors on-device SQLite migration 4.
-- Nutrition data is treated as sensitive: owner-only RLS, no anon access, cascades on account deletion.

create table public.diary_entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  name text not null check (char_length(name) between 1 and 120),
  amount_g numeric check (amount_g is null or (amount_g > 0 and amount_g <= 5000)),
  kcal numeric check (kcal is null or (kcal >= 0 and kcal <= 10000)),
  protein_g numeric check (protein_g is null or (protein_g >= 0 and protein_g <= 1000)),
  carbs_g numeric check (carbs_g is null or (carbs_g >= 0 and carbs_g <= 1000)),
  fat_g numeric check (fat_g is null or (fat_g >= 0 and fat_g <= 1000)),
  source text not null default 'manual' check (source in ('manual')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);
create index diary_entries_user_date_idx on public.diary_entries (user_id, entry_date);
create index diary_entries_user_server_updated_idx on public.diary_entries (user_id, server_updated_at);

create trigger diary_entries_skip_stale before update on public.diary_entries
  for each row execute function public.skip_stale_update();
create trigger diary_entries_server_updated_at before insert or update on public.diary_entries
  for each row execute function public.set_server_updated_at();

alter table public.diary_entries enable row level security;
create policy "diary_entries: read own" on public.diary_entries for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "diary_entries: insert own" on public.diary_entries for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "diary_entries: update own" on public.diary_entries for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "diary_entries: delete own" on public.diary_entries for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.diary_entries from anon;
