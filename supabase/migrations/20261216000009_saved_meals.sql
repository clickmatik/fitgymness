-- Saved meals: a named group of foods, copied from diary entries, to log again in one go.
-- Owner-only, synced like every other user table. Mirrors SQLite migration 16 and
-- src/features/nutrition/domain/savedMeals.ts. Items are copies: diary edits never change them.
create table public.saved_meals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index saved_meals_user_server_updated_idx on public.saved_meals (user_id, server_updated_at);

create table public.saved_meal_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  saved_meal_id uuid not null,
  position integer not null default 0 check (position >= 0),
  name text not null check (char_length(name) between 1 and 120),
  amount_g numeric check (amount_g is null or (amount_g > 0 and amount_g <= 5000)),
  kcal numeric check (kcal is null or (kcal >= 0 and kcal <= 10000)),
  protein_g numeric check (protein_g is null or (protein_g >= 0 and protein_g <= 1000)),
  carbs_g numeric check (carbs_g is null or (carbs_g >= 0 and carbs_g <= 1000)),
  fat_g numeric check (fat_g is null or (fat_g >= 0 and fat_g <= 1000)),
  source text not null default 'manual' check (source in ('manual', 'open_food_facts', 'ciqual')),
  external_id text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  -- Same source rules as diary entries.
  constraint saved_meal_items_external_id_check check (
    (source = 'manual' and external_id is null)
    or (source = 'open_food_facts' and external_id is not null and external_id ~ '^[0-9]{4,24}$')
    or (source = 'ciqual' and external_id is not null and external_id ~ '^[0-9]{1,6}$')
  ),
  -- An item can only belong to one of the user's own saved meals.
  foreign key (saved_meal_id, user_id) references public.saved_meals (id, user_id) on delete cascade
);
create index saved_meal_items_meal_idx on public.saved_meal_items (saved_meal_id, position);
create index saved_meal_items_user_server_updated_idx on public.saved_meal_items (user_id, server_updated_at);

do $$
declare t text;
begin
  foreach t in array array['saved_meals', 'saved_meal_items'] loop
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
