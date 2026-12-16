-- "Your day" onboarding answers (all optional, null = not said). Planned uses: meal plans
-- and reminders. Values mirror src/features/onboarding/domain/dailyRoutine.ts.
-- Optional: existing rows and older app versions keep working unchanged.
alter table public.training_preferences
  add column household_size smallint check (household_size between 1 and 10),
  add column cooking_minutes smallint check (cooking_minutes between 5 and 180),
  add column food_budget text check (food_budget in ('tight', 'moderate', 'flexible')),
  add column meals_per_day smallint check (meals_per_day between 1 and 8),
  add column training_time text check (training_time in ('morning', 'midday', 'afternoon', 'evening', 'varies')),
  -- Minutes after midnight (local time as the user typed it).
  add column bedtime_minutes smallint check (bedtime_minutes between 0 and 1439),
  add column wake_minutes smallint check (wake_minutes between 0 and 1439);
