-- Avoided exercises: exercise ids the user prefers not to do (a preference only; the app
-- keeps them in the library, marked). Preferred exercises are the existing favorites.
-- Optional: existing rows and older app versions keep working unchanged.
alter table public.training_preferences
  add column avoided_exercises text[] not null default '{}'
    check (cardinality(avoided_exercises) <= 300
           and char_length(array_to_string(avoided_exercises, ',')) <= 300 * 81);
