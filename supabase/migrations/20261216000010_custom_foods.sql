-- Custom foods: the user's own foods with values per 100 g, to log again by grams.
-- Owner-only, synced like every other user table. Mirrors SQLite migration 17 and
-- src/features/nutrition/domain/customFoods.ts.
create table public.custom_foods (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  brand text check (brand is null or char_length(brand) between 1 and 60),
  kcal_100g numeric check (kcal_100g is null or (kcal_100g >= 0 and kcal_100g <= 900)),
  protein_100g numeric check (protein_100g is null or (protein_100g >= 0 and protein_100g <= 100)),
  carbs_100g numeric check (carbs_100g is null or (carbs_100g >= 0 and carbs_100g <= 100)),
  fat_100g numeric check (fat_100g is null or (fat_100g >= 0 and fat_100g <= 100)),
  serving_g numeric check (serving_g is null or (serving_g > 0 and serving_g <= 2000)),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);
create index custom_foods_user_server_updated_idx on public.custom_foods (user_id, server_updated_at);

create trigger custom_foods_skip_stale before update on public.custom_foods for each row execute function public.skip_stale_update();
create trigger custom_foods_server_updated_at before insert or update on public.custom_foods for each row execute function public.set_server_updated_at();
alter table public.custom_foods enable row level security;
create policy "custom_foods: read own" on public.custom_foods for select to authenticated using ((select auth.uid()) = user_id);
create policy "custom_foods: insert own" on public.custom_foods for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "custom_foods: update own" on public.custom_foods for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "custom_foods: delete own" on public.custom_foods for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.custom_foods from anon;
