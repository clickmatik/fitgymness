-- Shopping list: manual items and recipe ingredients with an optional quantity (g / ml / pieces),
-- a category and a bought checkbox. Owner-only, synced under the general cloud consent like every
-- other user table. Mirrors SQLite migration 20 and src/features/nutrition/domain/shopping.ts.
-- No prices are stored: estimates come in a later slice and must be labelled as such.
create table public.shopping_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  amount numeric check (amount is null or (amount > 0 and amount <= 100000)),
  unit text check (unit is null or unit in ('g', 'ml', 'unit')),
  category text not null default 'other' check (category in ('produce', 'meatFish', 'dairyEggs', 'bakery', 'pantry', 'frozen', 'drinks', 'household', 'other')),
  checked boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  constraint shopping_items_quantity_check check ((amount is null) = (unit is null)),
  constraint shopping_items_pieces_check check (unit is distinct from 'unit' or amount <= 999)
);
create index shopping_items_user_server_updated_idx on public.shopping_items (user_id, server_updated_at);

create trigger shopping_items_skip_stale before update on public.shopping_items for each row execute function public.skip_stale_update();
create trigger shopping_items_server_updated_at before insert or update on public.shopping_items for each row execute function public.set_server_updated_at();

alter table public.shopping_items enable row level security;
create policy "shopping_items: read own" on public.shopping_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "shopping_items: insert own" on public.shopping_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "shopping_items: update own" on public.shopping_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "shopping_items: delete own" on public.shopping_items for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.shopping_items from anon;
