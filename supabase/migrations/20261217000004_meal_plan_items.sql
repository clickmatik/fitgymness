-- Weekly meal plan: a recipe (or a short free text) with servings in a day-and-meal slot.
-- Owner-only, synced under the general cloud consent like every other user table. Mirrors SQLite
-- migration 21 and src/features/nutrition/domain/mealPlan.ts. recipe_id has no foreign key on
-- purpose: recipes are soft-deleted and the plan keeps the title, so a deleted recipe leaves a
-- readable entry instead of failing the sync.
create table public.meal_plan_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_date date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  recipe_id uuid,
  title text not null check (char_length(title) between 1 and 80),
  servings numeric not null default 1 check (servings >= 0.5 and servings <= 20),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);
create index meal_plan_items_user_date_idx on public.meal_plan_items (user_id, plan_date);
create index meal_plan_items_user_server_updated_idx on public.meal_plan_items (user_id, server_updated_at);

create trigger meal_plan_items_skip_stale before update on public.meal_plan_items for each row execute function public.skip_stale_update();
create trigger meal_plan_items_server_updated_at before insert or update on public.meal_plan_items for each row execute function public.set_server_updated_at();

alter table public.meal_plan_items enable row level security;
create policy "meal_plan_items: read own" on public.meal_plan_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "meal_plan_items: insert own" on public.meal_plan_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "meal_plan_items: update own" on public.meal_plan_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "meal_plan_items: delete own" on public.meal_plan_items for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.meal_plan_items from anon;
