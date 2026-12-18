-- Subscription entitlements (Free / Pro), prepared for RevenueCat (FITGYMNESS_MASTER §6).
-- The ONLY writer is the server (a future RevenueCat webhook Edge Function using the service role):
-- clients can read their own row and can never grant themselves Pro. No row = Free.
-- revenuecat_events makes the webhook idempotent (each event id is processed once); it is not
-- readable by clients at all. Payments are NOT active yet: nothing writes these tables today.
create table public.subscription_entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  status text not null default 'active' check (status in ('active', 'grace_period', 'billing_issue', 'cancelled', 'expired')),
  product_id text check (product_id is null or char_length(product_id) between 1 and 200),
  store text check (store is null or store in ('app_store', 'play_store', 'promotional')),
  period text check (period is null or period in ('monthly', 'annual', 'trial', 'lifetime')),
  expires_at timestamptz,
  will_renew boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  server_updated_at timestamptz not null default now()
);

create trigger subscription_entitlements_server_updated_at before insert or update on public.subscription_entitlements for each row execute function public.set_server_updated_at();

alter table public.subscription_entitlements enable row level security;
create policy "subscription_entitlements: read own" on public.subscription_entitlements for select to authenticated using ((select auth.uid()) = user_id);
-- No insert / update / delete policies: only the service role (webhook) writes.
revoke all on public.subscription_entitlements from anon;
revoke insert, update, delete, truncate on public.subscription_entitlements from authenticated;

create table public.revenuecat_events (
  event_id text primary key check (char_length(event_id) between 1 and 200),
  user_id uuid references auth.users (id) on delete cascade,
  event_type text not null check (char_length(event_type) between 1 and 80),
  received_at timestamptz not null default now()
);
alter table public.revenuecat_events enable row level security;
-- No policies on purpose: invisible to clients; the service role bypasses RLS.
revoke all on public.revenuecat_events from anon, authenticated;
