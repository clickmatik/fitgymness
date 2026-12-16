-- Nutrition calculator inputs and daily targets, synced only after a SEPARATE explicit
-- consent ('body_metrics_sync') on top of the general cloud consent. Health data:
-- owner-only RLS, removed with the account (cascade), and deletable by the owner at any
-- time (withdrawing the consent deletes the row). Ranges mirror the app's validation
-- (src/features/nutrition/domain/calculator.ts INPUT_LIMITS, TargetsEditor LIMITS).
-- The safety screening keeps only its outcome, never the answers.

alter table public.consents drop constraint consents_consent_type_check;
alter table public.consents add constraint consents_consent_type_check
  check (consent_type in ('terms', 'privacy_policy', 'health_data_processing', 'ai_processing', 'marketing', 'body_metrics_sync'));

create table public.nutrition_goals (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  sex text check (sex in ('male', 'female')),
  height_cm numeric(5, 1) check (height_cm between 120 and 230),
  weight_kg numeric(5, 2) check (weight_kg between 35 and 300),
  activity text check (activity in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  goal text not null default 'maintain' check (goal in ('lose', 'maintain', 'gain')),
  pace text not null default 'gentle' check (pace in ('gentle', 'moderate')),
  screening text check (screening in ('clear', 'referred')),
  target_kcal smallint check (target_kcal between 800 and 6000),
  target_protein_g smallint check (target_protein_g between 0 and 500),
  target_carbs_g smallint check (target_carbs_g between 0 and 1000),
  target_fat_g smallint check (target_fat_g between 0 and 400),
  target_method text check (target_method in ('mifflin_st_jeor', 'manual')),
  targets_set_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  -- Targets are all present or all absent; a referral never keeps targets.
  constraint targets_complete check (
    (target_kcal is null) = (target_protein_g is null)
    and (target_kcal is null) = (target_carbs_g is null)
    and (target_kcal is null) = (target_fat_g is null)
    and (target_kcal is null) = (target_method is null)
  ),
  constraint referral_has_no_targets check (screening is distinct from 'referred' or target_kcal is null)
);

create trigger nutrition_goals_skip_stale
  before update on public.nutrition_goals
  for each row execute function public.skip_stale_update();
create trigger nutrition_goals_server_updated_at
  before insert or update on public.nutrition_goals
  for each row execute function public.set_server_updated_at();

alter table public.nutrition_goals enable row level security;
create policy "nutrition_goals: read own" on public.nutrition_goals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "nutrition_goals: insert own" on public.nutrition_goals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "nutrition_goals: update own" on public.nutrition_goals
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "nutrition_goals: delete own" on public.nutrition_goals
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.nutrition_goals from anon;
