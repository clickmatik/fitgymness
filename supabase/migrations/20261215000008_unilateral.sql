-- Unilateral work. A set may record the side it was done with (null = both sides or not
-- recorded), and a custom exercise can be marked as unilateral so the app offers the side.
-- Both are optional: existing rows and older app versions keep working unchanged.
alter table public.workout_sets add column side text check (side is null or side in ('left', 'right'));
alter table public.custom_exercises add column unilateral boolean not null default false;
