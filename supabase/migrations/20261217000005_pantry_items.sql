-- Pantry at home: what the user has, with an optional quantity (g / ml / pieces), a place
-- (cupboard, fridge, freezer) and an optional date the user typed from the package. Owner-only,
-- synced under the general cloud consent like every other user table. Mirrors SQLite migration 22
-- and src/features/nutrition/domain/pantry.ts.
create table public.pantry_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  amount numeric check (amount is null or (amount > 0 and amount <= 100000)),
  unit text check (unit is null or unit in ('g', 'ml', 'unit')),
  location text not null default 'pantry' check (location in ('pantry', 'fridge', 'freezer')),
  expires_on date,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  constraint pantry_items_quantity_check check ((amount is null) = (unit is null)),
  constraint pantry_items_pieces_check check (unit is distinct from 'unit' or amount <= 999)
);
create index pantry_items_user_server_updated_idx on public.pantry_items (user_id, server_updated_at);

create trigger pantry_items_skip_stale before update on public.pantry_items for each row execute function public.skip_stale_update();
create trigger pantry_items_server_updated_at before insert or update on public.pantry_items for each row execute function public.set_server_updated_at();

alter table public.pantry_items enable row level security;
create policy "pantry_items: read own" on public.pantry_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "pantry_items: insert own" on public.pantry_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "pantry_items: update own" on public.pantry_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "pantry_items: delete own" on public.pantry_items for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.pantry_items from anon;
