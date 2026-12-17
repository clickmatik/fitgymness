-- Recipes ("Mis recetas"): ingredients by weight with copied values per 100 g, split into servings.
-- Owner-only, synced like every other user table under the general cloud consent. Mirrors SQLite
-- migration 19 and src/features/nutrition/domain/recipes.ts. Ingredient values are copies: later
-- changes to "Mis alimentos" or source data never change a recipe.
create table public.recipes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  servings integer not null default 1 check (servings between 1 and 50),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index recipes_user_server_updated_idx on public.recipes (user_id, server_updated_at);

create table public.recipe_ingredients (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id uuid not null,
  position integer not null default 0 check (position >= 0),
  name text not null check (char_length(name) between 1 and 120),
  amount_g numeric not null check (amount_g > 0 and amount_g <= 5000),
  kcal_100g numeric check (kcal_100g is null or (kcal_100g >= 0 and kcal_100g <= 900)),
  protein_100g numeric check (protein_100g is null or (protein_100g >= 0 and protein_100g <= 100)),
  carbs_100g numeric check (carbs_100g is null or (carbs_100g >= 0 and carbs_100g <= 100)),
  fat_100g numeric check (fat_100g is null or (fat_100g >= 0 and fat_100g <= 100)),
  source text not null default 'manual' check (source in ('manual', 'open_food_facts', 'ciqual')),
  external_id text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  -- Same source rules as diary entries and saved meal items.
  constraint recipe_ingredients_external_id_check check (
    (source = 'manual' and external_id is null)
    or (source = 'open_food_facts' and external_id is not null and external_id ~ '^[0-9]{4,24}$')
    or (source = 'ciqual' and external_id is not null and external_id ~ '^[0-9]{1,6}$')
  ),
  -- An ingredient can only belong to one of the user's own recipes.
  foreign key (recipe_id, user_id) references public.recipes (id, user_id) on delete cascade
);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id, position);
create index recipe_ingredients_user_server_updated_idx on public.recipe_ingredients (user_id, server_updated_at);

do $$
declare t text;
begin
  foreach t in array array['recipes', 'recipe_ingredients'] loop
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
