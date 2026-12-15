-- Supersets: adjacent exercises (by position) sharing a superset_id are done back to back.
-- The id is client-generated and only groups rows inside one session or routine, so no
-- foreign key. Nullable: existing rows and older app versions keep working unchanged.
alter table public.workout_exercises add column superset_id uuid;
alter table public.routine_exercises add column superset_id uuid;
