-- RLS & integrity tests. Each block raises on failure (psql ON_ERROR_STOP).
\set alice '''11111111-1111-1111-1111-111111111111'''
\set bob   '''22222222-2222-2222-2222-222222222222'''

insert into auth.users (id, email) values (:alice, 'alice@example.test'), (:bob, 'bob@example.test');

-- Helper: run as an authenticated user / as anon.
create function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- 1. Sign-up trigger created profiles
select pg_temp.check((select count(*) from public.profiles) = 2, 'profiles auto-created on sign-up');

-- 2. Alice can read/update only her own profile
begin;
select pg_temp.as_user(:alice);
select pg_temp.check((select count(*) from public.profiles) = 1, 'alice sees exactly one profile');
update public.profiles set display_name = 'Hacked', updated_at = now() + interval '1 hour' where id = :bob;
select pg_temp.as_user(:alice);
update public.profiles set display_name = 'Alice', birth_date = '1990-05-01', updated_at = now() where id = :alice;
commit;
select pg_temp.check((select display_name from public.profiles where id = :bob) = '', 'alice cannot modify bob profile');
select pg_temp.check((select display_name from public.profiles where id = :alice) = 'Alice', 'alice can update own profile');

-- 3. Adult-only enforcement
do $$
begin
  begin
    update public.profiles set birth_date = current_date - interval '17 years', updated_at = now() + interval '2 hours'
      where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'FAILED: minor birth date accepted';
  exception when check_violation then
    raise notice 'ok - under-18 birth date rejected';
  end;
end $$;

-- 4. Anonymous clients see nothing and cannot write
begin;
select pg_temp.as_anon();
do $$
begin
  begin
    perform count(*) from public.profiles;
    raise exception 'FAILED: anon could read profiles';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read profiles';
  end;
end $$;
commit;

-- 5. Workout ownership
begin;
select pg_temp.as_user(:alice);
insert into public.workout_sessions (id, name, status, started_at, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Push', 'active', now(), now(), now());
insert into public.workout_exercises (id, session_id, exercise_id, position, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'barbell_bench_press', 0, now(), now());
insert into public.workout_sets (id, workout_exercise_id, position, set_type, weight_kg, reps, completed, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000002', 0, 'working', 80, 8, true, now(), now());
commit;
select pg_temp.check((select user_id from public.workout_sessions where id = 'aaaaaaaa-0000-0000-0000-000000000001') = :alice, 'user_id defaults to auth.uid()');

begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.workout_sessions) = 0, 'bob cannot see alice sessions');
select pg_temp.check((select count(*) from public.workout_sets) = 0, 'bob cannot see alice sets');
update public.workout_sets set weight_kg = 1, updated_at = now() + interval '1 day';
delete from public.workout_sessions;
commit;
select pg_temp.check((select weight_kg from public.workout_sets where id = 'aaaaaaaa-0000-0000-0000-000000000003') = 80, 'bob cannot update alice sets');
select pg_temp.check((select count(*) from public.workout_sessions) = 1, 'bob cannot delete alice sessions');

-- 6. Bob cannot attach rows to Alice's session, nor spoof user_id
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.workout_exercises (id, session_id, exercise_id, position, created_at, updated_at)
      values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'back_squat', 1, now(), now());
    raise exception 'FAILED: bob attached an exercise to alice session';
  exception when foreign_key_violation then
    raise notice 'ok - cross-user parent rejected by composite FK';
  end;
  begin
    insert into public.workout_sessions (id, user_id, name, status, started_at, created_at, updated_at)
      values ('bbbbbbbb-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Spoof', 'active', now(), now(), now());
    raise exception 'FAILED: bob inserted a row owned by alice';
  exception when insufficient_privilege then
    raise notice 'ok - spoofed user_id rejected by RLS';
  end;
  perform set_config('role', 'postgres', true);
end $$;

-- 7. Last-writer-wins: stale updates are ignored, idempotent upsert works
begin;
select pg_temp.as_user(:alice);
insert into public.workout_sets (id, workout_exercise_id, position, set_type, weight_kg, reps, completed, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000002', 0, 'working', 85, 8, true, now(), '2000-01-01')
  on conflict (id) do update set weight_kg = excluded.weight_kg, updated_at = excluded.updated_at;
commit;
select pg_temp.check((select weight_kg from public.workout_sets where id = 'aaaaaaaa-0000-0000-0000-000000000003') = 80, 'stale upsert ignored');
begin;
select pg_temp.as_user(:alice);
insert into public.workout_sets (id, workout_exercise_id, position, set_type, weight_kg, reps, completed, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000002', 0, 'working', 85, 8, true, now(), now() + interval '1 minute')
  on conflict (id) do update set weight_kg = excluded.weight_kg, updated_at = excluded.updated_at;
commit;
select pg_temp.check((select weight_kg from public.workout_sets where id = 'aaaaaaaa-0000-0000-0000-000000000003') = 85, 'newer upsert applied');
select pg_temp.check((select count(*) from public.workout_sets) = 1, 'upsert retries never duplicate rows');

-- 8. Consents are append-only
begin;
select pg_temp.as_user(:alice);
insert into public.consents (consent_type, granted, document_version) values ('privacy_policy', true, '2026-12-draft');
update public.consents set granted = false;
delete from public.consents;
commit;
select pg_temp.check((select bool_and(granted) from public.consents) and (select count(*) from public.consents) = 1, 'consents cannot be edited or deleted');

-- 9. Value constraints
do $$
begin
  begin
    insert into public.workout_sets (id, user_id, workout_exercise_id, position, set_type, reps, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000002', 1, 'working', -3, now(), now());
    raise exception 'FAILED: negative reps accepted';
  exception when check_violation then
    raise notice 'ok - negative reps rejected';
  end;
end $$;

-- 9b. Routines: ownership, cross-user links rejected, value checks
begin;
select pg_temp.as_user(:alice);
insert into public.routines (id, name, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000010', 'Push A', now(), now());
insert into public.routine_exercises (id, routine_id, exercise_id, position, target_sets, rep_min, rep_max, rest_seconds, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000011', 'aaaaaaaa-0000-0000-0000-000000000010', 'barbell_bench_press', 0, 3, 6, 10, 120, now(), now());
update public.workout_sessions set routine_id = 'aaaaaaaa-0000-0000-0000-000000000010', updated_at = now() + interval '2 minutes'
  where id = 'aaaaaaaa-0000-0000-0000-000000000001';
commit;
select pg_temp.check((select routine_id from public.workout_sessions where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'aaaaaaaa-0000-0000-0000-000000000010', 'session linked to own routine');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.routines) = 0 and (select count(*) from public.routine_exercises) = 0, 'bob cannot see alice routines');
update public.routine_exercises set target_sets = 9, updated_at = now() + interval '1 day';
commit;
select pg_temp.check((select target_sets from public.routine_exercises where id = 'aaaaaaaa-0000-0000-0000-000000000011') = 3, 'bob cannot update alice routines');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.workout_sessions (id, routine_id, name, status, started_at, created_at, updated_at)
      values ('bbbbbbbb-0000-0000-0000-000000000010', 'aaaaaaaa-0000-0000-0000-000000000010', 'Steal', 'active', now(), now(), now());
    raise exception 'FAILED: bob linked a session to alice routine';
  exception when foreign_key_violation then
    raise notice 'ok - session cannot reference another user routine';
  end;
  begin
    insert into public.routine_exercises (id, routine_id, exercise_id, position, target_sets, created_at, updated_at)
      values ('bbbbbbbb-0000-0000-0000-000000000011', 'aaaaaaaa-0000-0000-0000-000000000010', 'back_squat', 1, 3, now(), now());
    raise exception 'FAILED: bob added an exercise to alice routine';
  exception when foreign_key_violation then
    raise notice 'ok - routine exercise cannot target another user routine';
  end;
  perform set_config('role', 'postgres', true);
  begin
    insert into public.routine_exercises (id, user_id, routine_id, exercise_id, position, target_sets, rep_min, rep_max, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000010', 'back_squat', 1, 3, 12, 8, now(), now());
    raise exception 'FAILED: inverted rep range accepted';
  exception when check_violation then
    raise notice 'ok - inverted rep range rejected';
  end;
end $$;

-- 9c. Nutrition diary: owner-only access, value checks, anon has no access
begin;
select pg_temp.as_user(:alice);
insert into public.diary_entries (id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000020', '2026-12-15', 'breakfast', 'Avena', 60, 233.4, 8.1, 35.8, 4.2, now(), now());
commit;
select pg_temp.check((select user_id from public.diary_entries where id = 'aaaaaaaa-0000-0000-0000-000000000020') = :alice::uuid, 'diary row owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.diary_entries) = 0, 'bob cannot see alice diary');
update public.diary_entries set kcal = 1, updated_at = now() + interval '1 day';
delete from public.diary_entries;
commit;
select pg_temp.check((select kcal from public.diary_entries where id = 'aaaaaaaa-0000-0000-0000-000000000020') = 233.4, 'bob cannot update or delete alice diary');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.diary_entries (id, user_id, entry_date, meal, name, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '2026-12-15', 'lunch', 'Spoof', now(), now());
    raise exception 'FAILED: bob wrote a diary row for alice';
  exception when insufficient_privilege then
    raise notice 'ok - diary row for another user rejected';
  end;
  begin
    insert into public.diary_entries (id, entry_date, meal, name, kcal, created_at, updated_at)
      values (gen_random_uuid(), '2026-12-15', 'lunch', 'Bad', -1, now(), now());
    raise exception 'FAILED: negative kcal accepted';
  exception when check_violation then
    raise notice 'ok - negative kcal rejected';
  end;
  begin
    insert into public.diary_entries (id, entry_date, meal, name, created_at, updated_at)
      values (gen_random_uuid(), '2026-12-15', 'brunch', 'Bad', now(), now());
    raise exception 'FAILED: unknown meal accepted';
  exception when check_violation then
    raise notice 'ok - unknown meal rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.diary_entries;
    raise exception 'FAILED: anon read the diary';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read the diary';
  end;
  perform set_config('role', 'postgres', true);
end $$;

-- 9e. Diary sources: Open Food Facts rows carry a numeric barcode, manual rows never do
begin;
select pg_temp.as_user(:alice);
insert into public.diary_entries (id, entry_date, meal, name, amount_g, kcal, source, external_id, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000021', '2026-12-16', 'lunch', 'Pechuga de pavo', 100, 89, 'open_food_facts', '8480000057105', now(), now());
commit;
select pg_temp.check((select source || ':' || external_id from public.diary_entries where id = 'aaaaaaaa-0000-0000-0000-000000000021') = 'open_food_facts:8480000057105', 'open food facts entry stored with barcode');
select pg_temp.check((select external_id from public.diary_entries where id = 'aaaaaaaa-0000-0000-0000-000000000020') is null, 'existing manual entry has no external id');
do $$
declare bad record;
begin
  for bad in select * from (values
      ('open_food_facts', null::text, 'off without barcode'),
      ('open_food_facts', '84800abc', 'non-numeric barcode'),
      ('open_food_facts', '123', 'too short barcode'),
      ('manual', '8480000057105', 'manual with barcode'),
      ('ai', null::text, 'unknown source')) as v(src, ext, label)
  loop
    begin
      insert into public.diary_entries (id, user_id, entry_date, meal, name, source, external_id, created_at, updated_at)
        values (gen_random_uuid(), (select id from auth.users limit 1), '2026-12-16', 'lunch', 'Bad', bad.src, bad.ext, now(), now());
      raise exception 'FAILED: % accepted', bad.label;
    exception when check_violation then
      raise notice 'ok - % rejected', bad.label;
    end;
  end loop;
end $$;

-- 9f. Diary sources: Ciqual rows carry a numeric food code
begin;
select pg_temp.as_user(:alice);
insert into public.diary_entries (id, entry_date, meal, name, amount_g, kcal, source, external_id, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000022', '2026-12-16', 'lunch', 'Pechuga de pollo', 150, 165, 'ciqual', '36017', now(), now());
commit;
select pg_temp.check((select source || ':' || external_id from public.diary_entries where id = 'aaaaaaaa-0000-0000-0000-000000000022') = 'ciqual:36017', 'ciqual entry stored with food code');
do $$
declare bad record;
begin
  for bad in select * from (values
      ('ciqual', null::text, 'ciqual without code'),
      ('ciqual', '36a17', 'non-numeric ciqual code'),
      ('ciqual', '1234567', 'too long ciqual code')) as v(src, ext, label)
  loop
    begin
      insert into public.diary_entries (id, user_id, entry_date, meal, name, source, external_id, created_at, updated_at)
        values (gen_random_uuid(), (select id from auth.users limit 1), '2026-12-16', 'lunch', 'Bad', bad.src, bad.ext, now(), now());
      raise exception 'FAILED: % accepted', bad.label;
    exception when check_violation then
      raise notice 'ok - % rejected', bad.label;
    end;
  end loop;
end $$;

-- 9g. Exercise favorites: owner-only, exercise id format, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.exercise_favorites (id, exercise_id, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000030', 'barbell_bench_press', now(), now());
commit;
select pg_temp.check((select user_id from public.exercise_favorites where id = 'aaaaaaaa-0000-0000-0000-000000000030') = :alice::uuid, 'favorite owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.exercise_favorites) = 0, 'bob cannot see alice favorites');
update public.exercise_favorites set deleted_at = now(), updated_at = now() + interval '1 day';
delete from public.exercise_favorites;
commit;
select pg_temp.check((select deleted_at from public.exercise_favorites where id = 'aaaaaaaa-0000-0000-0000-000000000030') is null, 'bob cannot update or delete alice favorites');
begin;
select pg_temp.as_user(:alice);
update public.exercise_favorites set deleted_at = now(), updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-000000000030';
commit;
select pg_temp.check((select deleted_at from public.exercise_favorites where id = 'aaaaaaaa-0000-0000-0000-000000000030') is null, 'stale favorite update ignored');
do $$
declare bad record;
begin
  for bad in select * from (values
      ('Bench', 'uppercase exercise id'),
      ('bench-press', 'dashed exercise id'),
      ('', 'empty exercise id'),
      (repeat('a', 65), 'too long exercise id')) as v(ex, label)
  loop
    begin
      insert into public.exercise_favorites (id, user_id, exercise_id, created_at, updated_at)
        values (gen_random_uuid(), (select id from auth.users limit 1), bad.ex, now(), now());
      raise exception 'FAILED: % accepted', bad.label;
    exception when check_violation then
      raise notice 'ok - % rejected', bad.label;
    end;
  end loop;
end $$;
do $$
begin
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.exercise_favorites;
    raise exception 'FAILED: anon read favorites';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read favorites';
  end;
  perform set_config('role', 'postgres', true);
end $$;

-- 9h. Custom exercises: owner-only, value checks, stale updates ignored, usable in workouts
begin;
select pg_temp.as_user(:alice);
insert into public.custom_exercises (id, name, primary_muscle, equipment, movement, tracking, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000040', 'Press Hammer inclinado', 'chest', 'machine', 'horizontal_push', 'weight_reps', now(), now());
commit;
select pg_temp.check((select user_id from public.custom_exercises where id = 'aaaaaaaa-0000-0000-0000-000000000040') = :alice::uuid, 'custom exercise owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.custom_exercises) = 0, 'bob cannot see alice custom exercises');
update public.custom_exercises set name = 'hacked', updated_at = now() + interval '1 day';
delete from public.custom_exercises;
commit;
select pg_temp.check((select name from public.custom_exercises where id = 'aaaaaaaa-0000-0000-0000-000000000040') = 'Press Hammer inclinado', 'bob cannot update or delete alice custom exercises');
begin;
select pg_temp.as_user(:alice);
update public.custom_exercises set name = 'Old name', updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-000000000040';
commit;
select pg_temp.check((select name from public.custom_exercises where id = 'aaaaaaaa-0000-0000-0000-000000000040') = 'Press Hammer inclinado', 'stale custom exercise update ignored');
-- The derived exercise id passes the workout/routine exercise id rule.
select pg_temp.check(('custom_' || replace('aaaaaaaa-0000-0000-0000-000000000040', '-', '')) ~ '^[a-z0-9_]{1,64}$', 'derived custom exercise id is a valid exercise id');
do $$
declare bad record;
begin
  for bad in select * from (values
      ('', 'chest', 'machine', 'squat', 'weight_reps', 'empty name'),
      (repeat('a', 81), 'chest', 'machine', 'squat', 'weight_reps', 'too long name'),
      ('X', 'neck', 'machine', 'squat', 'weight_reps', 'unknown muscle'),
      ('X', 'chest', 'rope', 'squat', 'weight_reps', 'unknown equipment'),
      ('X', 'chest', 'machine', 'twist', 'weight_reps', 'unknown movement'),
      ('X', 'chest', 'machine', 'squat', 'calories', 'unknown tracking')) as v(n, m, e, mv, tr, label)
  loop
    begin
      insert into public.custom_exercises (id, user_id, name, primary_muscle, equipment, movement, tracking, created_at, updated_at)
        values (gen_random_uuid(), (select id from auth.users limit 1), bad.n, bad.m, bad.e, bad.mv, bad.tr, now(), now());
      raise exception 'FAILED: % accepted', bad.label;
    exception when check_violation then
      raise notice 'ok - % rejected', bad.label;
    end;
  end loop;
end $$;
do $$
begin
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.custom_exercises;
    raise exception 'FAILED: anon read custom exercises';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read custom exercises';
  end;
  perform set_config('role', 'postgres', true);
end $$;

-- 9d. The sign-up trigger function is not callable through the API
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if has_function_privilege(r, 'public.handle_new_user()', 'execute') then
      raise exception 'FAILED: % can execute handle_new_user', r;
    end if;
  end loop;
  raise notice 'ok - anon and authenticated cannot execute handle_new_user';
end $$;

-- 9i. Supersets: nullable group id on workout and routine exercises; owner-only like the rows
begin;
select pg_temp.as_user(:alice);
update public.workout_exercises set superset_id = 'aaaaaaaa-0000-0000-0000-0000000000a1', updated_at = now() + interval '10 days'
  where id = 'aaaaaaaa-0000-0000-0000-000000000002';
update public.routine_exercises set superset_id = 'aaaaaaaa-0000-0000-0000-0000000000a1', updated_at = now() + interval '10 days'
  where id = 'aaaaaaaa-0000-0000-0000-000000000011';
commit;
select pg_temp.check((select superset_id from public.workout_exercises where id = 'aaaaaaaa-0000-0000-0000-000000000002') = 'aaaaaaaa-0000-0000-0000-0000000000a1'::uuid, 'alice sets a workout superset');
select pg_temp.check((select superset_id from public.routine_exercises where id = 'aaaaaaaa-0000-0000-0000-000000000011') = 'aaaaaaaa-0000-0000-0000-0000000000a1'::uuid, 'alice sets a routine superset');
begin;
select pg_temp.as_user(:bob);
update public.workout_exercises set superset_id = null, updated_at = now() + interval '20 days';
update public.routine_exercises set superset_id = null, updated_at = now() + interval '20 days';
commit;
select pg_temp.check((select count(*) from public.workout_exercises where superset_id is not null) = 1
  and (select count(*) from public.routine_exercises where superset_id is not null) = 1, 'bob cannot change alice supersets');
begin;
select pg_temp.as_user(:alice);
update public.workout_exercises set superset_id = null, updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-000000000002';
commit;
select pg_temp.check((select superset_id from public.workout_exercises where id = 'aaaaaaaa-0000-0000-0000-000000000002') is not null, 'stale superset update ignored');
do $$
begin
  begin
    update public.workout_exercises set superset_id = 'not-a-uuid' where id = 'aaaaaaaa-0000-0000-0000-000000000002';
    raise exception 'FAILED: non-uuid superset id accepted';
  exception when invalid_text_representation then
    raise notice 'ok - non-uuid superset id rejected';
  end;
end $$;

-- 9j. Unilateral: optional side on sets (left/right only), unilateral flag on custom exercises
begin;
select pg_temp.as_user(:alice);
update public.workout_sets set side = 'left', updated_at = now() + interval '10 days' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
update public.custom_exercises set unilateral = true, updated_at = now() + interval '10 days' where id = 'aaaaaaaa-0000-0000-0000-000000000040';
commit;
select pg_temp.check((select side from public.workout_sets where id = 'aaaaaaaa-0000-0000-0000-000000000003') = 'left', 'alice records a side');
select pg_temp.check((select unilateral from public.custom_exercises where id = 'aaaaaaaa-0000-0000-0000-000000000040'), 'alice marks a custom exercise unilateral');
select pg_temp.check((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'custom_exercises' and column_name = 'unilateral') = 'false', 'unilateral defaults to false');
begin;
select pg_temp.as_user(:bob);
update public.workout_sets set side = 'right', updated_at = now() + interval '20 days';
commit;
select pg_temp.check((select side from public.workout_sets where id = 'aaaaaaaa-0000-0000-0000-000000000003') = 'left', 'bob cannot change alice sides');
do $$
begin
  begin
    update public.workout_sets set side = 'middle' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
    raise exception 'FAILED: unknown side accepted';
  exception when check_violation then
    raise notice 'ok - unknown side rejected';
  end;
end $$;

-- 9k. Weekly plan: weekdays bitmask on routines (0..127), owner-only like the rows
select pg_temp.check((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'routines' and column_name = 'weekdays') = '0', 'weekdays defaults to 0');
begin;
select pg_temp.as_user(:alice);
update public.routines set weekdays = 21, updated_at = now() + interval '10 days' where id = 'aaaaaaaa-0000-0000-0000-000000000010';
commit;
select pg_temp.check((select weekdays from public.routines where id = 'aaaaaaaa-0000-0000-0000-000000000010') = 21, 'alice plans a routine on Mon/Wed/Fri');
begin;
select pg_temp.as_user(:bob);
update public.routines set weekdays = 127, updated_at = now() + interval '20 days';
commit;
select pg_temp.check((select weekdays from public.routines where id = 'aaaaaaaa-0000-0000-0000-000000000010') = 21, 'bob cannot change alice weekdays');
do $$
begin
  begin
    update public.routines set weekdays = 128 where id = 'aaaaaaaa-0000-0000-0000-000000000010';
    raise exception 'FAILED: weekdays above 127 accepted';
  exception when check_violation then
    raise notice 'ok - weekdays above 127 rejected';
  end;
  begin
    update public.routines set weekdays = -1 where id = 'aaaaaaaa-0000-0000-0000-000000000010';
    raise exception 'FAILED: negative weekdays accepted';
  exception when check_violation then
    raise notice 'ok - negative weekdays rejected';
  end;
end $$;

-- 9l. Routine folders: folder name on routines ('' = none, at most 40 characters), owner-only
select pg_temp.check((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'routines' and column_name = 'folder') = '''''::text', 'folder defaults to empty');
begin;
select pg_temp.as_user(:alice);
update public.routines set folder = 'Pierna', updated_at = now() + interval '30 days' where id = 'aaaaaaaa-0000-0000-0000-000000000010';
commit;
select pg_temp.check((select folder from public.routines where id = 'aaaaaaaa-0000-0000-0000-000000000010') = 'Pierna', 'alice files a routine in a folder');
begin;
select pg_temp.as_user(:bob);
update public.routines set folder = 'robada', updated_at = now() + interval '40 days';
commit;
select pg_temp.check((select folder from public.routines where id = 'aaaaaaaa-0000-0000-0000-000000000010') = 'Pierna', 'bob cannot change alice folders');
do $$
begin
  begin
    update public.routines set folder = repeat('x', 41) where id = 'aaaaaaaa-0000-0000-0000-000000000010';
    raise exception 'FAILED: folder longer than 40 accepted';
  exception when check_violation then
    raise notice 'ok - folder longer than 40 rejected';
  end;
end $$;

-- 9m. Avoided exercises on training preferences: default empty, owner-only, capped at 300
select pg_temp.check((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'training_preferences' and column_name = 'avoided_exercises') = '''{}''::text[]', 'avoided_exercises defaults to empty');
begin;
select pg_temp.as_user(:alice);
insert into public.training_preferences (user_id, avoided_exercises) values (:alice, array['back_squat', 'deadlift'])
  on conflict (user_id) do update set avoided_exercises = excluded.avoided_exercises, updated_at = now() + interval '50 days';
commit;
select pg_temp.check((select avoided_exercises from public.training_preferences where user_id = :alice) = array['back_squat', 'deadlift'], 'alice stores avoided exercises');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.training_preferences where user_id = :alice) = 0, 'bob cannot see alice avoided exercises');
update public.training_preferences set avoided_exercises = '{}', updated_at = now() + interval '60 days' where user_id = :alice;
commit;
select pg_temp.check((select cardinality(avoided_exercises) from public.training_preferences where user_id = :alice) = 2, 'bob cannot change alice avoided exercises');
do $$
begin
  begin
    update public.training_preferences set avoided_exercises = array(select 'e' || g from generate_series(1, 301) g);
    raise exception 'FAILED: more than 300 avoided exercises accepted';
  exception when check_violation then
    raise notice 'ok - more than 300 avoided exercises rejected';
  end;
end $$;

-- 9n. Diet and allergens on training preferences: allowed values only, owner-only
select pg_temp.check((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'training_preferences' and column_name = 'allergens') = '''{}''::text[]', 'allergens defaults to empty');
begin;
select pg_temp.as_user(:alice);
update public.training_preferences set diet = 'vegan', allergens = array['milk', 'nuts'], updated_at = now() + interval '70 days' where user_id = :alice;
commit;
select pg_temp.check((select diet = 'vegan' and allergens = array['milk', 'nuts'] from public.training_preferences where user_id = :alice), 'alice stores diet and allergens');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.training_preferences where allergens <> '{}') = 0, 'bob cannot see alice allergens');
update public.training_preferences set allergens = '{}', updated_at = now() + interval '80 days' where user_id = :alice;
commit;
select pg_temp.check((select cardinality(allergens) from public.training_preferences where user_id = :alice) = 2, 'bob cannot change alice allergens');
do $$
begin
  begin
    update public.training_preferences set allergens = array['milk', 'kiwi'];
    raise exception 'FAILED: unknown allergen accepted';
  exception when check_violation then
    raise notice 'ok - unknown allergen rejected';
  end;
  begin
    update public.training_preferences set diet = 'keto';
    raise exception 'FAILED: unknown diet accepted';
  exception when check_violation then
    raise notice 'ok - unknown diet rejected';
  end;
end $$;

-- 9o. "Your day" answers on training preferences: ranges and allowed values, owner-only
begin;
select pg_temp.as_user(:alice);
update public.training_preferences set household_size = 2, cooking_minutes = 30, food_budget = 'tight', meals_per_day = 4,
  training_time = 'evening', bedtime_minutes = 1410, wake_minutes = 420, updated_at = now() + interval '90 days' where user_id = :alice;
commit;
select pg_temp.check((select household_size = 2 and food_budget = 'tight' and bedtime_minutes = 1410 from public.training_preferences where user_id = :alice), 'alice stores her day');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.training_preferences where bedtime_minutes is not null) = 0, 'bob cannot see alice sleep times');
update public.training_preferences set bedtime_minutes = 0, updated_at = now() + interval '100 days' where user_id = :alice;
commit;
select pg_temp.check((select bedtime_minutes from public.training_preferences where user_id = :alice) = 1410, 'bob cannot change alice sleep times');
do $$
declare
  bad text;
begin
  foreach bad in array array['household_size = 11', 'cooking_minutes = 2', 'food_budget = ''cheap''', 'meals_per_day = 0',
                              'training_time = ''night''', 'bedtime_minutes = 1440', 'wake_minutes = -1']
  loop
    begin
      execute 'update public.training_preferences set ' || bad;
      raise exception 'FAILED: % accepted', bad;
    exception when check_violation then
      raise notice 'ok - % rejected', bad;
    end;
  end loop;
end $$;

-- 9p. Nutrition goals (health data): separate consent type, owner-only, consistent targets
begin;
select pg_temp.as_user(:alice);
insert into public.consents (consent_type, granted, document_version) values ('body_metrics_sync', true, 'draft-2026-12');
insert into public.nutrition_goals (user_id, sex, height_cm, weight_kg, activity, goal, pace, screening, target_kcal, target_protein_g, target_carbs_g, target_fat_g, target_method, targets_set_at)
  values (:alice, 'female', 165.5, 61.25, 'moderate', 'maintain', 'gentle', 'clear', 2000, 110, 240, 70, 'mifflin_st_jeor', now());
commit;
select pg_temp.check((select weight_kg = 61.25 and target_kcal = 2000 from public.nutrition_goals where user_id = :alice), 'alice stores her calculator data');
select pg_temp.check((select count(*) from public.consents where user_id = :alice and consent_type = 'body_metrics_sync') = 1, 'body_metrics_sync consent accepted');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.nutrition_goals) = 0, 'bob cannot see alice body data');
update public.nutrition_goals set weight_kg = 100, updated_at = now() + interval '1 day' where user_id = :alice;
delete from public.nutrition_goals where user_id = :alice;
commit;
select pg_temp.check((select weight_kg from public.nutrition_goals where user_id = :alice) = 61.25, 'bob cannot change or delete alice body data');
do $$
begin
  begin
    perform set_config('role', 'anon', true);
    perform count(*) from public.nutrition_goals;
    raise exception 'FAILED: anon could read nutrition_goals';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read nutrition_goals';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.nutrition_goals set target_protein_g = null;
    raise exception 'FAILED: partial targets accepted';
  exception when check_violation then
    raise notice 'ok - partial targets rejected';
  end;
  begin
    update public.nutrition_goals set screening = 'referred';
    raise exception 'FAILED: referral with targets accepted';
  exception when check_violation then
    raise notice 'ok - referral with targets rejected';
  end;
  begin
    update public.nutrition_goals set weight_kg = 20;
    raise exception 'FAILED: implausible weight accepted';
  exception when check_violation then
    raise notice 'ok - implausible weight rejected';
  end;
  begin
    update public.nutrition_goals set target_kcal = 500;
    raise exception 'FAILED: kcal below 800 accepted';
  exception when check_violation then
    raise notice 'ok - kcal below 800 rejected';
  end;
  begin
    insert into public.consents (user_id, consent_type, granted, document_version) values ((select id from auth.users limit 1), 'tracking_everything', true, 'x');
    raise exception 'FAILED: unknown consent type accepted';
  exception when check_violation then
    raise notice 'ok - unknown consent type rejected';
  end;
end $$;
-- Stale writes are ignored (an older device cannot overwrite a newer copy).
begin;
select pg_temp.as_user(:alice);
update public.nutrition_goals set weight_kg = 70, updated_at = now() - interval '1 day' where user_id = :alice;
commit;
select pg_temp.check((select weight_kg from public.nutrition_goals where user_id = :alice) = 61.25, 'stale calculator update ignored');
-- Withdrawing the consent: the owner can delete her copy.
begin;
select pg_temp.as_user(:alice);
delete from public.nutrition_goals where user_id = :alice;
commit;
select pg_temp.check((select count(*) from public.nutrition_goals where user_id = :alice) = 0, 'alice can delete her body data');
-- Re-insert so the account-deletion cascade below also covers this table.
begin;
select pg_temp.as_user(:alice);
insert into public.nutrition_goals (user_id, goal, pace) values (:alice, 'maintain', 'gentle');
commit;

-- 9q. Water logs: owner-only, amount limits, stale updates ignored; water goal limits
begin;
select pg_temp.as_user(:alice);
insert into public.water_logs (id, log_date, amount_ml, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000060', '2026-12-16', 250, now(), now());
update public.training_preferences set water_goal_ml = 2000 where user_id = :alice;
commit;
select pg_temp.check((select user_id from public.water_logs where id = 'aaaaaaaa-0000-0000-0000-000000000060') = :alice::uuid, 'water log owned by alice');
select pg_temp.check((select water_goal_ml from public.training_preferences where user_id = :alice) = 2000, 'alice stores a water goal');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.water_logs) = 0, 'bob cannot see alice water logs');
update public.water_logs set amount_ml = 3000, updated_at = now() + interval '1 day';
delete from public.water_logs;
commit;
select pg_temp.check((select amount_ml from public.water_logs where id = 'aaaaaaaa-0000-0000-0000-000000000060') = 250, 'bob cannot change or delete alice water logs');
do $$
begin
  begin
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
    insert into public.water_logs (id, user_id, log_date, amount_ml, created_at, updated_at)
      values ('bbbbbbbb-0000-0000-0000-000000000062', '11111111-1111-1111-1111-111111111111', '2026-12-16', 250, now(), now());
    raise exception 'FAILED: inserted a water log for another user';
  exception when insufficient_privilege then
    raise notice 'ok - cannot insert water logs for another user';
  end;
  perform set_config('role', 'postgres', true);
  begin
    perform set_config('role', 'anon', true);
    perform count(*) from public.water_logs;
    raise exception 'FAILED: anon could read water_logs';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read water_logs';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.water_logs set amount_ml = 0;
    raise exception 'FAILED: zero water amount accepted';
  exception when check_violation then
    raise notice 'ok - zero water amount rejected';
  end;
  begin
    update public.water_logs set amount_ml = 3001;
    raise exception 'FAILED: water amount above 3000 accepted';
  exception when check_violation then
    raise notice 'ok - water amount above 3000 rejected';
  end;
  begin
    update public.training_preferences set water_goal_ml = 100;
    raise exception 'FAILED: water goal below 500 accepted';
  exception when check_violation then
    raise notice 'ok - water goal below 500 rejected';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.water_logs set amount_ml = 500, updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-000000000060';
commit;
select pg_temp.check((select amount_ml from public.water_logs where id = 'aaaaaaaa-0000-0000-0000-000000000060') = 250, 'stale water update ignored');

-- 9r. Habits: owner-only, value checks, logs only for own habits, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.habits (id, name, icon, weekdays, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000070', 'Caminar', 'walk-outline', 127, now(), now());
insert into public.habit_logs (id, habit_id, log_date, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000071', 'aaaaaaaa-0000-0000-0000-000000000070', '2026-12-16', now(), now());
commit;
select pg_temp.check((select user_id from public.habit_logs where id = 'aaaaaaaa-0000-0000-0000-000000000071') = :alice::uuid, 'habit log owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.habits) = 0 and (select count(*) from public.habit_logs) = 0, 'bob cannot see alice habits');
update public.habits set name = 'Hacked', updated_at = now() + interval '1 day';
update public.habit_logs set deleted_at = now(), updated_at = now() + interval '1 day';
delete from public.habit_logs;
delete from public.habits;
commit;
select pg_temp.check((select name from public.habits where id = 'aaaaaaaa-0000-0000-0000-000000000070') = 'Caminar'
  and (select deleted_at from public.habit_logs where id = 'aaaaaaaa-0000-0000-0000-000000000071') is null, 'bob cannot change or delete alice habits');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.habit_logs (id, habit_id, log_date, created_at, updated_at)
      values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000070', '2026-12-16', now(), now());
    raise exception 'FAILED: bob logged alice habit';
  exception when foreign_key_violation then
    raise notice 'ok - bob cannot log a habit he does not own';
  end;
  begin
    insert into public.habits (id, user_id, name, icon, weekdays, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Spoof', 'walk-outline', 1, now(), now());
    raise exception 'FAILED: bob created a habit for alice';
  exception when insufficient_privilege then
    raise notice 'ok - habit for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.habits;
    raise exception 'FAILED: anon could read habits';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read habits';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.habits set weekdays = 0;
    raise exception 'FAILED: habit with no days accepted';
  exception when check_violation then
    raise notice 'ok - habit with no days rejected';
  end;
  begin
    update public.habits set name = '';
    raise exception 'FAILED: empty habit name accepted';
  exception when check_violation then
    raise notice 'ok - empty habit name rejected';
  end;
  begin
    update public.habits set icon = 'Bad Icon!';
    raise exception 'FAILED: bad icon accepted';
  exception when check_violation then
    raise notice 'ok - bad habit icon rejected';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.habits set name = 'Viejo', updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-000000000070';
commit;
select pg_temp.check((select name from public.habits where id = 'aaaaaaaa-0000-0000-0000-000000000070') = 'Caminar', 'stale habit update ignored');

-- 9s. Sleep log: owner-only, value checks, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.sleep_logs (id, night_date, bed_minutes, wake_minutes, quality, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000080', '2026-12-16', 1410, 420, 4, now(), now());
commit;
select pg_temp.check((select user_id from public.sleep_logs where id = 'aaaaaaaa-0000-0000-0000-000000000080') = :alice::uuid, 'sleep log owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.sleep_logs) = 0, 'bob cannot see alice sleep');
update public.sleep_logs set quality = 1, updated_at = now() + interval '1 day';
delete from public.sleep_logs;
commit;
select pg_temp.check((select quality from public.sleep_logs where id = 'aaaaaaaa-0000-0000-0000-000000000080') = 4, 'bob cannot change or delete alice sleep');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.sleep_logs (id, user_id, night_date, bed_minutes, wake_minutes, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '2026-12-16', 0, 420, now(), now());
    raise exception 'FAILED: bob wrote a sleep log for alice';
  exception when insufficient_privilege then
    raise notice 'ok - sleep log for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.sleep_logs;
    raise exception 'FAILED: anon could read sleep_logs';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read sleep_logs';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.sleep_logs set bed_minutes = 1440;
    raise exception 'FAILED: bedtime 24:00 accepted';
  exception when check_violation then
    raise notice 'ok - bedtime out of range rejected';
  end;
  begin
    update public.sleep_logs set quality = 0;
    raise exception 'FAILED: quality 0 accepted';
  exception when check_violation then
    raise notice 'ok - quality out of range rejected';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.sleep_logs set quality = 1, updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-000000000080';
commit;
select pg_temp.check((select quality from public.sleep_logs where id = 'aaaaaaaa-0000-0000-0000-000000000080') = 4, 'stale sleep update ignored');

-- 9t. Saved meals: owner-only, items only in own meals, source rules, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.saved_meals (id, name, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000090', 'Desayuno habitual', now(), now());
insert into public.saved_meal_items (id, saved_meal_id, position, name, amount_g, kcal, source, external_id, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-000000000091', 'aaaaaaaa-0000-0000-0000-000000000090', 0, 'Avena', 60, 233, 'ciqual', '9310', now(), now());
commit;
select pg_temp.check((select user_id from public.saved_meal_items where id = 'aaaaaaaa-0000-0000-0000-000000000091') = :alice::uuid, 'saved meal item owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.saved_meals) = 0 and (select count(*) from public.saved_meal_items) = 0, 'bob cannot see alice saved meals');
update public.saved_meals set name = 'Hacked', updated_at = now() + interval '1 day';
update public.saved_meal_items set kcal = 1, updated_at = now() + interval '1 day';
delete from public.saved_meal_items;
delete from public.saved_meals;
commit;
select pg_temp.check((select name from public.saved_meals where id = 'aaaaaaaa-0000-0000-0000-000000000090') = 'Desayuno habitual'
  and (select kcal from public.saved_meal_items where id = 'aaaaaaaa-0000-0000-0000-000000000091') = 233, 'bob cannot change or delete alice saved meals');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.saved_meal_items (id, saved_meal_id, name, created_at, updated_at)
      values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000090', 'Intruso', now(), now());
    raise exception 'FAILED: bob added an item to alice saved meal';
  exception when foreign_key_violation then
    raise notice 'ok - bob cannot add items to a saved meal he does not own';
  end;
  begin
    insert into public.saved_meals (id, user_id, name, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Spoof', now(), now());
    raise exception 'FAILED: bob created a saved meal for alice';
  exception when insufficient_privilege then
    raise notice 'ok - saved meal for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.saved_meals;
    raise exception 'FAILED: anon could read saved_meals';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read saved_meals';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.saved_meals set name = '';
    raise exception 'FAILED: empty saved meal name accepted';
  exception when check_violation then
    raise notice 'ok - empty saved meal name rejected';
  end;
  begin
    update public.saved_meal_items set source = 'manual';
    raise exception 'FAILED: manual item with external id accepted';
  exception when check_violation then
    raise notice 'ok - saved meal item source rules enforced';
  end;
  begin
    update public.saved_meal_items set kcal = -1;
    raise exception 'FAILED: negative kcal accepted';
  exception when check_violation then
    raise notice 'ok - negative kcal rejected';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.saved_meals set name = 'Viejo', updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-000000000090';
commit;
select pg_temp.check((select name from public.saved_meals where id = 'aaaaaaaa-0000-0000-0000-000000000090') = 'Desayuno habitual', 'stale saved meal update ignored');

-- 9u. Custom foods: owner-only, value checks, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.custom_foods (id, name, kcal_100g, protein_100g, serving_g, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000a0', 'Granola casera', 450, 12.5, 40, now(), now());
commit;
select pg_temp.check((select user_id from public.custom_foods where id = 'aaaaaaaa-0000-0000-0000-0000000000a0') = :alice::uuid, 'custom food owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.custom_foods) = 0, 'bob cannot see alice custom foods');
update public.custom_foods set name = 'Hacked', updated_at = now() + interval '1 day';
delete from public.custom_foods;
commit;
select pg_temp.check((select name from public.custom_foods where id = 'aaaaaaaa-0000-0000-0000-0000000000a0') = 'Granola casera', 'bob cannot change or delete alice custom foods');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.custom_foods (id, user_id, name, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Spoof', now(), now());
    raise exception 'FAILED: bob created a custom food for alice';
  exception when insufficient_privilege then
    raise notice 'ok - custom food for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.custom_foods;
    raise exception 'FAILED: anon could read custom_foods';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read custom_foods';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.custom_foods set kcal_100g = 901;
    raise exception 'FAILED: kcal over 900 per 100 g accepted';
  exception when check_violation then
    raise notice 'ok - custom food kcal per 100 g limited';
  end;
  begin
    update public.custom_foods set serving_g = 0;
    raise exception 'FAILED: zero serving accepted';
  exception when check_violation then
    raise notice 'ok - custom food zero serving rejected';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.custom_foods set name = 'Viejo', updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-0000000000a0';
commit;
select pg_temp.check((select name from public.custom_foods where id = 'aaaaaaaa-0000-0000-0000-0000000000a0') = 'Granola casera', 'stale custom food update ignored');

-- 9v. Body log: owner-only, value checks, at least one value, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.body_logs (id, log_date, weight_kg, waist_cm, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000b0', '2026-12-17', 82.5, 86, now(), now());
commit;
select pg_temp.check((select user_id from public.body_logs where id = 'aaaaaaaa-0000-0000-0000-0000000000b0') = :alice::uuid, 'body log owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.body_logs) = 0, 'bob cannot see alice body log');
update public.body_logs set weight_kg = 50, updated_at = now() + interval '1 day';
delete from public.body_logs;
commit;
select pg_temp.check((select weight_kg from public.body_logs where id = 'aaaaaaaa-0000-0000-0000-0000000000b0') = 82.5, 'bob cannot change or delete alice body log');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.body_logs (id, user_id, log_date, weight_kg, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '2026-12-17', 70, now(), now());
    raise exception 'FAILED: bob created a body log for alice';
  exception when insufficient_privilege then
    raise notice 'ok - body log for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.body_logs;
    raise exception 'FAILED: anon could read body_logs';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read body_logs';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.body_logs set weight_kg = 401;
    raise exception 'FAILED: weight over 400 kg accepted';
  exception when check_violation then
    raise notice 'ok - body weight range enforced';
  end;
  begin
    update public.body_logs set thigh_cm = 5;
    raise exception 'FAILED: thigh under 10 cm accepted';
  exception when check_violation then
    raise notice 'ok - body measurement range enforced';
  end;
  begin
    update public.body_logs set weight_kg = null, waist_cm = null;
    raise exception 'FAILED: empty body log accepted';
  exception when check_violation then
    raise notice 'ok - empty body log rejected';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.body_logs set weight_kg = 60, updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-0000000000b0';
commit;
select pg_temp.check((select weight_kg from public.body_logs where id = 'aaaaaaaa-0000-0000-0000-0000000000b0') = 82.5, 'stale body log update ignored');
begin;
select pg_temp.as_user(:alice);
insert into public.consents (consent_type, granted, document_version) values ('body_log_sync', false, 'draft-2026-12');
delete from public.body_logs where user_id = :alice::uuid;
commit;
select pg_temp.check((select count(*) from public.consents where user_id = :alice and consent_type = 'body_log_sync') = 1, 'body_log_sync consent accepted');
select pg_temp.check((select count(*) from public.body_logs) = 0, 'alice can delete her own body log (withdrawal)');
begin;
select pg_temp.as_user(:alice);
insert into public.body_logs (id, log_date, thigh_cm, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000b1', '2026-12-17', 55.5, now(), now());
commit;

-- 9w. Recipes: owner-only, ingredients only in own recipes, value and source rules, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.recipes (id, name, servings, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000c0', 'Lentejas', 4, now(), now());
insert into public.recipe_ingredients (id, recipe_id, position, name, amount_g, kcal_100g, protein_100g, source, external_id, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000c1', 'aaaaaaaa-0000-0000-0000-0000000000c0', 0, 'Lentejas, secas', 300, 315, 24.6, 'ciqual', '20504', now(), now());
commit;
select pg_temp.check((select user_id from public.recipe_ingredients where id = 'aaaaaaaa-0000-0000-0000-0000000000c1') = :alice::uuid, 'recipe ingredient owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.recipes) = 0 and (select count(*) from public.recipe_ingredients) = 0, 'bob cannot see alice recipes');
update public.recipes set name = 'Hacked', updated_at = now() + interval '1 day';
update public.recipe_ingredients set amount_g = 1, updated_at = now() + interval '1 day';
delete from public.recipe_ingredients;
delete from public.recipes;
commit;
select pg_temp.check((select name from public.recipes where id = 'aaaaaaaa-0000-0000-0000-0000000000c0') = 'Lentejas'
  and (select amount_g from public.recipe_ingredients where id = 'aaaaaaaa-0000-0000-0000-0000000000c1') = 300, 'bob cannot change or delete alice recipes');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.recipe_ingredients (id, recipe_id, name, amount_g, created_at, updated_at)
      values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-0000000000c0', 'Intruso', 10, now(), now());
    raise exception 'FAILED: bob added an ingredient to alice recipe';
  exception when foreign_key_violation then
    raise notice 'ok - bob cannot add ingredients to a recipe he does not own';
  end;
  begin
    insert into public.recipes (id, user_id, name, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Spoof', now(), now());
    raise exception 'FAILED: bob created a recipe for alice';
  exception when insufficient_privilege then
    raise notice 'ok - recipe for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.recipe_ingredients;
    raise exception 'FAILED: anon could read recipe_ingredients';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read recipe_ingredients';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.recipes set servings = 51;
    raise exception 'FAILED: 51 servings accepted';
  exception when check_violation then
    raise notice 'ok - servings limited to 1-50';
  end;
  begin
    update public.recipe_ingredients set amount_g = 0;
    raise exception 'FAILED: ingredient without grams accepted';
  exception when check_violation then
    raise notice 'ok - ingredient grams must be positive';
  end;
  begin
    update public.recipe_ingredients set kcal_100g = 901;
    raise exception 'FAILED: 901 kcal per 100 g accepted';
  exception when check_violation then
    raise notice 'ok - kcal per 100 g limited';
  end;
  begin
    update public.recipe_ingredients set source = 'manual';
    raise exception 'FAILED: manual ingredient with external id accepted';
  exception when check_violation then
    raise notice 'ok - recipe ingredient source rules enforced';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.recipes set name = 'Viejo', updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-0000000000c0';
commit;
select pg_temp.check((select name from public.recipes where id = 'aaaaaaaa-0000-0000-0000-0000000000c0') = 'Lentejas', 'stale recipe update ignored');

-- 9x. Shopping list: owner-only, quantity and category rules, booleans, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.shopping_items (id, name, amount, unit, category, checked, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000d0', 'Lentejas', 300, 'g', 'pantry', false, now(), now());
commit;
select pg_temp.check((select user_id from public.shopping_items where id = 'aaaaaaaa-0000-0000-0000-0000000000d0') = :alice::uuid, 'shopping item owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.shopping_items) = 0, 'bob cannot see alice shopping list');
update public.shopping_items set checked = true, updated_at = now() + interval '1 day';
delete from public.shopping_items;
commit;
select pg_temp.check((select checked from public.shopping_items where id = 'aaaaaaaa-0000-0000-0000-0000000000d0') = false, 'bob cannot change or delete alice shopping items');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.shopping_items (id, user_id, name, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Spoof', now(), now());
    raise exception 'FAILED: bob created a shopping item for alice';
  exception when insufficient_privilege then
    raise notice 'ok - shopping item for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.shopping_items;
    raise exception 'FAILED: anon could read shopping_items';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read shopping_items';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.shopping_items set unit = null;
    raise exception 'FAILED: amount without unit accepted';
  exception when check_violation then
    raise notice 'ok - amount and unit go together';
  end;
  begin
    update public.shopping_items set unit = 'unit', amount = 1000;
    raise exception 'FAILED: 1000 pieces accepted';
  exception when check_violation then
    raise notice 'ok - pieces limited to 999';
  end;
  begin
    update public.shopping_items set category = 'snacks';
    raise exception 'FAILED: unknown category accepted';
  exception when check_violation then
    raise notice 'ok - shopping categories enforced';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.shopping_items set checked = true, updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-0000000000d0';
commit;
select pg_temp.check((select checked from public.shopping_items where id = 'aaaaaaaa-0000-0000-0000-0000000000d0') = false, 'stale shopping update ignored');

-- 9y. Meal plan: owner-only, meal and servings rules, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.meal_plan_items (id, plan_date, meal, recipe_id, title, servings, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000e0', '2026-12-14', 'lunch', 'aaaaaaaa-0000-0000-0000-0000000000c0', 'Lentejas', 2, now(), now());
commit;
select pg_temp.check((select user_id from public.meal_plan_items where id = 'aaaaaaaa-0000-0000-0000-0000000000e0') = :alice::uuid, 'meal plan item owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.meal_plan_items) = 0, 'bob cannot see alice meal plan');
update public.meal_plan_items set title = 'Hacked', updated_at = now() + interval '1 day';
delete from public.meal_plan_items;
commit;
select pg_temp.check((select title from public.meal_plan_items where id = 'aaaaaaaa-0000-0000-0000-0000000000e0') = 'Lentejas', 'bob cannot change or delete alice meal plan');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.meal_plan_items (id, user_id, plan_date, meal, title, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '2026-12-14', 'lunch', 'Spoof', now(), now());
    raise exception 'FAILED: bob planned a meal for alice';
  exception when insufficient_privilege then
    raise notice 'ok - meal plan item for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.meal_plan_items;
    raise exception 'FAILED: anon could read meal_plan_items';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read meal_plan_items';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.meal_plan_items set servings = 0.4;
    raise exception 'FAILED: 0.4 servings accepted';
  exception when check_violation then
    raise notice 'ok - planned servings limited to 0.5-20';
  end;
  begin
    update public.meal_plan_items set meal = 'brunch';
    raise exception 'FAILED: unknown meal accepted';
  exception when check_violation then
    raise notice 'ok - planned meal type enforced';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.meal_plan_items set title = 'Viejo', updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-0000000000e0';
commit;
select pg_temp.check((select title from public.meal_plan_items where id = 'aaaaaaaa-0000-0000-0000-0000000000e0') = 'Lentejas', 'stale meal plan update ignored');

-- 9z. Pantry: owner-only, place and quantity rules, stale updates ignored
begin;
select pg_temp.as_user(:alice);
insert into public.pantry_items (id, name, amount, unit, location, expires_on, created_at, updated_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000f0', 'Leche', 1000, 'ml', 'fridge', '2026-12-24', now(), now());
commit;
select pg_temp.check((select user_id from public.pantry_items where id = 'aaaaaaaa-0000-0000-0000-0000000000f0') = :alice::uuid, 'pantry item owned by alice');
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.pantry_items) = 0, 'bob cannot see alice pantry');
update public.pantry_items set name = 'Hacked', updated_at = now() + interval '1 day';
delete from public.pantry_items;
commit;
select pg_temp.check((select name from public.pantry_items where id = 'aaaaaaaa-0000-0000-0000-0000000000f0') = 'Leche', 'bob cannot change or delete alice pantry');
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.pantry_items (id, user_id, name, created_at, updated_at)
      values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Spoof', now(), now());
    raise exception 'FAILED: bob added to alice pantry';
  exception when insufficient_privilege then
    raise notice 'ok - pantry item for another user rejected';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.pantry_items;
    raise exception 'FAILED: anon could read pantry_items';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read pantry_items';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.pantry_items set location = 'garage';
    raise exception 'FAILED: unknown pantry place accepted';
  exception when check_violation then
    raise notice 'ok - pantry place enforced';
  end;
  begin
    update public.pantry_items set unit = null;
    raise exception 'FAILED: amount without unit accepted';
  exception when check_violation then
    raise notice 'ok - pantry amount and unit go together';
  end;
end $$;
begin;
select pg_temp.as_user(:alice);
update public.pantry_items set name = 'Viejo', updated_at = '2000-01-01' where id = 'aaaaaaaa-0000-0000-0000-0000000000f0';
commit;
select pg_temp.check((select name from public.pantry_items where id = 'aaaaaaaa-0000-0000-0000-0000000000f0') = 'Leche', 'stale pantry update ignored');

-- 9za. Subscription entitlements: read own only; clients can never grant themselves Pro
insert into public.subscription_entitlements (user_id, plan, status, store, period, expires_at, will_renew)
  values (:alice, 'pro', 'active', 'app_store', 'monthly', now() + interval '30 days', true);
insert into public.revenuecat_events (event_id, user_id, event_type) values ('evt_1', :alice, 'INITIAL_PURCHASE');
begin;
select pg_temp.as_user(:alice);
select pg_temp.check((select plan from public.subscription_entitlements) = 'pro', 'alice reads her entitlement');
commit;
begin;
select pg_temp.as_user(:bob);
select pg_temp.check((select count(*) from public.subscription_entitlements) = 0, 'bob cannot see alice entitlement');
commit;
do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into public.subscription_entitlements (user_id, plan) values ('22222222-2222-2222-2222-222222222222', 'pro');
    raise exception 'FAILED: bob granted himself pro';
  exception when insufficient_privilege then
    raise notice 'ok - client cannot insert an entitlement';
  end;
  perform set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
  begin
    update public.subscription_entitlements set expires_at = now() + interval '100 years';
    raise exception 'FAILED: alice extended her own entitlement';
  exception when insufficient_privilege then
    raise notice 'ok - client cannot update an entitlement';
  end;
  begin
    perform count(*) from public.revenuecat_events;
    raise exception 'FAILED: client could read revenuecat_events';
  exception when insufficient_privilege then
    raise notice 'ok - clients cannot read revenuecat_events';
  end;
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.subscription_entitlements;
    raise exception 'FAILED: anon could read subscription_entitlements';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read subscription_entitlements';
  end;
  perform set_config('role', 'postgres', true);
  begin
    update public.subscription_entitlements set plan = 'gold';
    raise exception 'FAILED: unknown plan accepted';
  exception when check_violation then
    raise notice 'ok - plan enforced';
  end;
  begin
    insert into public.revenuecat_events (event_id, event_type) values ('evt_1', 'RENEWAL');
    raise exception 'FAILED: duplicate RevenueCat event accepted';
  exception when unique_violation then
    raise notice 'ok - RevenueCat events are processed once';
  end;
end $$;

-- 9zb. apply_revenuecat_event: service role only, idempotent, stale-safe, patch keeps other fields
do $$
declare r text;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    perform public.apply_revenuecat_event('evt_x', 'INITIAL_PURCHASE', array['22222222-2222-2222-2222-222222222222']::uuid[], 'upsert', '{"plan":"pro","status":"active","last_event_at":"2026-12-18T10:00:00Z"}');
    raise exception 'FAILED: a client could apply a RevenueCat event';
  exception when insufficient_privilege then
    raise notice 'ok - clients cannot apply RevenueCat events';
  end;
  perform set_config('role', 'service_role', true);
  r := public.apply_revenuecat_event('evt_b1', 'INITIAL_PURCHASE', array['99999999-9999-9999-9999-999999999999', '22222222-2222-2222-2222-222222222222']::uuid[], 'upsert',
    '{"plan":"pro","status":"active","product_id":"pro_monthly","store":"app_store","period":"monthly","expires_at":"2027-01-18T10:00:00Z","will_renew":true,"last_event_at":"2026-12-18T10:00:00Z"}');
  if r <> 'ok' then raise exception 'FAILED: purchase not applied (%)', r; end if;
  if (select plan from public.subscription_entitlements where user_id = '22222222-2222-2222-2222-222222222222') <> 'pro' then raise exception 'FAILED: bob not pro'; end if;
  raise notice 'ok - purchase grants pro to the first real user id';
  if public.apply_revenuecat_event('evt_b1', 'INITIAL_PURCHASE', array['22222222-2222-2222-2222-222222222222']::uuid[], 'upsert', '{"plan":"pro","status":"active","last_event_at":"2026-12-18T10:00:00Z"}') <> 'duplicate' then
    raise exception 'FAILED: duplicate event applied twice';
  end if;
  raise notice 'ok - duplicate event ignored';
  r := public.apply_revenuecat_event('evt_b2', 'CANCELLATION', array['22222222-2222-2222-2222-222222222222']::uuid[], 'patch', '{"status":"cancelled","will_renew":false,"last_event_at":"2026-12-19T10:00:00Z"}');
  if r <> 'ok' or (select plan || '/' || status || '/' || will_renew::text || '/' || product_id from public.subscription_entitlements where user_id = '22222222-2222-2222-2222-222222222222') <> 'pro/cancelled/false/pro_monthly' then
    raise exception 'FAILED: cancellation patch wrong';
  end if;
  raise notice 'ok - cancellation keeps pro until expiry and other fields';
  if public.apply_revenuecat_event('evt_b0', 'EXPIRATION', array['22222222-2222-2222-2222-222222222222']::uuid[], 'patch', '{"plan":"free","status":"expired","last_event_at":"2026-12-17T10:00:00Z"}') <> 'stale'
     or (select plan from public.subscription_entitlements where user_id = '22222222-2222-2222-2222-222222222222') <> 'pro' then
    raise exception 'FAILED: late event overwrote a newer one';
  end if;
  raise notice 'ok - late (stale) event ignored';
  if public.apply_revenuecat_event('evt_b3', 'INITIAL_PURCHASE', array['99999999-9999-9999-9999-999999999999']::uuid[], 'upsert', '{"plan":"pro","status":"active","last_event_at":"2026-12-18T10:00:00Z"}') <> 'no_user' then
    raise exception 'FAILED: unknown user accepted';
  end if;
  raise notice 'ok - unknown user ignored';
  perform set_config('role', 'postgres', true);
end $$;

-- 9zc. AI usage ledger: read own only, no client writes; reserve_ai_usage is service-role only,
-- idempotent, enforces daily / monthly limits, counts simulated and real usage apart, ignores errors
do $$
declare r jsonb;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    perform public.reserve_ai_usage('a0000000-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'coach', false, 5, 10);
    raise exception 'FAILED: a client could reserve AI usage';
  exception when insufficient_privilege then
    raise notice 'ok - clients cannot reserve AI usage';
  end;
  begin
    insert into public.ai_usage_records (id, user_id, feature, simulated) values ('a0000000-0000-4000-8000-000000000002', '22222222-2222-2222-2222-222222222222', 'coach', false);
    raise exception 'FAILED: a client could write its own AI usage';
  exception when insufficient_privilege then
    raise notice 'ok - clients cannot write AI usage';
  end;
  perform set_config('role', 'service_role', true);
  r := public.reserve_ai_usage('b0000000-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'coach', false, 2, 3);
  if r->>'result' <> 'reserved' or (r->>'used_today')::int <> 1 then raise exception 'FAILED: first reserve %', r; end if;
  if public.reserve_ai_usage('b0000000-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'coach', false, 2, 3)->>'result' <> 'duplicate' then
    raise exception 'FAILED: a retried request was charged twice';
  end if;
  raise notice 'ok - retried request id is not charged twice';
  r := public.reserve_ai_usage('b0000000-0000-4000-8000-000000000002', '22222222-2222-2222-2222-222222222222', 'coach', false, 2, 3);
  if r->>'result' <> 'reserved' then raise exception 'FAILED: second reserve %', r; end if;
  r := public.reserve_ai_usage('b0000000-0000-4000-8000-000000000003', '22222222-2222-2222-2222-222222222222', 'coach', false, 2, 3);
  if r->>'result' <> 'over_daily' or exists (select 1 from public.ai_usage_records where id = 'b0000000-0000-4000-8000-000000000003') then
    raise exception 'FAILED: daily limit not enforced %', r;
  end if;
  raise notice 'ok - daily limit enforced and nothing reserved';
  update public.ai_usage_records set status = 'error' where id = 'b0000000-0000-4000-8000-000000000002';
  r := public.reserve_ai_usage('b0000000-0000-4000-8000-000000000004', '22222222-2222-2222-2222-222222222222', 'coach', false, 2, 3);
  if r->>'result' <> 'reserved' then raise exception 'FAILED: failed requests should not count %', r; end if;
  raise notice 'ok - failed requests do not count';
  -- Yesterday-in-this-month row: counts for the month, not for today (skipped on the 1st of a month).
  if date_trunc('month', now() at time zone 'utc') < date_trunc('day', now() at time zone 'utc') then
    insert into public.ai_usage_records (id, user_id, feature, status, simulated, created_at)
    values ('b0000000-0000-4000-8000-000000000005', '22222222-2222-2222-2222-222222222222', 'coach', 'ok', false, now() - interval '1 day');
    r := public.reserve_ai_usage('b0000000-0000-4000-8000-000000000006', '22222222-2222-2222-2222-222222222222', 'coach', false, 10, 3);
    if r->>'result' <> 'over_monthly' then raise exception 'FAILED: monthly limit not enforced %', r; end if;
    raise notice 'ok - monthly limit enforced';
  end if;
  r := public.reserve_ai_usage('b0000000-0000-4000-8000-000000000007', '22222222-2222-2222-2222-222222222222', 'coach', true, 2, 3);
  if r->>'result' <> 'reserved' or (r->>'used_today')::int <> 1 then raise exception 'FAILED: simulated usage should be counted apart %', r; end if;
  raise notice 'ok - simulated usage counted apart from real usage';
  perform public.reserve_ai_usage('c0000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'coach', true, 5, 10);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
  if (select count(*) from public.ai_usage_records) <> 1 then raise exception 'FAILED: alice sees other users AI usage'; end if;
  raise notice 'ok - AI usage readable only by its owner';
  perform set_config('role', 'postgres', true);
end $$;

-- 9zd. Social: own profile only, unique handle, friend requests by exact handle, blocks hide
-- everything (and are never revealed), opt-in sharing with whitelisted payloads, one support
-- per user per event, write-only reports, anon locked out.
insert into auth.users (id, email) values ('33333333-3333-3333-3333-333333333333', 'carol@example.test');
create function pg_temp.sub(uid text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', uid, true);
end $$;
do $$
declare
  a constant text := '11111111-1111-1111-1111-111111111111';
  b constant text := '22222222-2222-2222-2222-222222222222';
  c constant text := '33333333-3333-3333-3333-333333333333';
  r text;
  fid uuid;
  ev uuid;
  n integer;
begin
  -- anon
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.social_send_request('bob_lifts');
    raise exception 'FAILED: anon could call social functions';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot call social functions';
  end;
  begin
    perform count(*) from public.social_profiles;
    raise exception 'FAILED: anon could read social_profiles';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot read social profiles';
  end;

  -- profiles
  perform pg_temp.sub(a);
  if public.social_send_request('bob_lifts') <> 'no_profile' then raise exception 'FAILED: request without a profile'; end if;
  raise notice 'ok - a social profile is needed before sending requests';
  insert into public.social_profiles (handle, display_name) values ('alice_fit', 'Alice');
  begin
    insert into public.social_profiles (user_id, handle) values (b::uuid, 'fake_bob');
    raise exception 'FAILED: alice created a profile for bob';
  exception when insufficient_privilege then
    raise notice 'ok - cannot create a social profile for someone else';
  end;
  begin
    update public.social_profiles set handle = 'Bad Handle!' where user_id = a::uuid;
    raise exception 'FAILED: invalid handle accepted';
  exception when check_violation then
    raise notice 'ok - handle format enforced';
  end;
  perform pg_temp.sub(b);
  insert into public.social_profiles (handle, display_name, share_activity) values ('bob_lifts', 'Bob', true);
  begin
    insert into public.social_profiles (handle) values ('alice_fit');
    raise exception 'FAILED: duplicate handle accepted';
  exception when unique_violation then
    raise notice 'ok - handles are unique';
  end;
  if (select count(*) from public.social_profiles) <> 1 then raise exception 'FAILED: bob sees other social profiles'; end if;
  raise notice 'ok - social profiles are not browsable';
  perform pg_temp.sub(c);
  insert into public.social_profiles (handle, display_name, share_activity) values ('carol_runs', 'Carol', true);

  -- requests
  perform pg_temp.sub(a);
  if public.social_send_request('nobody_here') <> 'not_found' then raise exception 'FAILED: unknown handle'; end if;
  if public.social_send_request('alice_fit') <> 'self' then raise exception 'FAILED: self request'; end if;
  if public.social_send_request(' BOB_lifts ') <> 'sent' then raise exception 'FAILED: request to bob'; end if;
  if public.social_send_request('bob_lifts') <> 'already' then raise exception 'FAILED: duplicate request'; end if;
  raise notice 'ok - friend request by exact handle, once';
  begin
    insert into public.friendships (requester_id, addressee_id, status) values (a::uuid, c::uuid, 'accepted');
    raise exception 'FAILED: client wrote a friendship directly';
  exception when insufficient_privilege then
    raise notice 'ok - friendships only change through the functions';
  end;
  select friendship_id into fid from public.social_connections() where state = 'outgoing';
  if public.social_respond_request(fid, true) <> 'not_found' then raise exception 'FAILED: requester accepted own request'; end if;
  raise notice 'ok - only the addressee can accept';
  perform pg_temp.sub(c);
  if (select count(*) from public.social_connections()) <> 0 or (select count(*) from public.friendships) <> 0 then
    raise exception 'FAILED: carol sees other people''s requests';
  end if;
  raise notice 'ok - outsiders cannot see requests';
  perform pg_temp.sub(b);
  select friendship_id into fid from public.social_connections() where state = 'incoming' and handle = 'alice_fit';
  if fid is null then raise exception 'FAILED: bob does not see the incoming request'; end if;
  if public.social_respond_request(fid, true) <> 'accepted' then raise exception 'FAILED: bob accept'; end if;
  perform pg_temp.sub(a);
  if (select state from public.social_connections() where handle = 'bob_lifts') <> 'friend' then raise exception 'FAILED: not friends'; end if;
  raise notice 'ok - accepted request makes both friends';
  -- crossed requests auto-accept
  perform pg_temp.sub(c);
  if public.social_send_request('alice_fit') <> 'sent' then raise exception 'FAILED: carol request'; end if;
  perform pg_temp.sub(a);
  if public.social_send_request('carol_runs') <> 'accepted' then raise exception 'FAILED: crossed request should accept'; end if;
  raise notice 'ok - crossed requests become a friendship';

  -- sharing
  perform pg_temp.sub(a);
  if public.social_share_activity('workout:w1', 'workout', '{"name":"Push","sets":12}', now()) <> 'sharing_off' then
    raise exception 'FAILED: shared while sharing is off';
  end if;
  raise notice 'ok - sharing is off by default';
  begin
    insert into public.activity_events (user_id, source_key, kind, payload, occurred_at) values (a::uuid, 'x:1', 'workout', '{}', now());
    raise exception 'FAILED: client inserted an activity event directly';
  exception when insufficient_privilege then
    raise notice 'ok - activity only shared through the function';
  end;
  perform pg_temp.sub(b);
  if public.social_share_activity('workout:b1', 'workout', '{"name":"Legs","bodyweightKg":80}', now()) <> 'invalid' then
    raise exception 'FAILED: body weight accepted in a shared payload';
  end if;
  if public.social_share_activity('record:b1', 'record', '{"exerciseId":"squat","weightKg":120,"calories":300}', now()) <> 'invalid' then
    raise exception 'FAILED: calories accepted in a shared payload';
  end if;
  if public.social_share_activity('x:b1', 'weight_loss', '{}', now()) <> 'invalid' then raise exception 'FAILED: unknown kind accepted'; end if;
  raise notice 'ok - payloads are whitelisted (no body weight or calories)';
  if public.social_share_activity('workout:b1', 'workout', '{"name":"Legs","sets":15,"durationMin":50}', now() - interval '1 hour') <> 'shared' then
    raise exception 'FAILED: bob share';
  end if;
  if public.social_share_activity('workout:b1', 'workout', '{"name":"Legs","sets":15,"durationMin":50}', now()) <> 'duplicate' then
    raise exception 'FAILED: duplicate share';
  end if;
  raise notice 'ok - sharing the same thing twice is idempotent';
  select id into ev from public.activity_events where source_key = 'workout:b1';

  -- feed + support
  perform pg_temp.sub(a);
  if (select count(*) from public.social_feed()) <> 1 then raise exception 'FAILED: alice feed should show bob event'; end if;
  if (select count(*) from public.activity_events) <> 0 then raise exception 'FAILED: alice reads bob events directly'; end if;
  raise notice 'ok - friends see shared activity only through the feed';
  if public.social_support(ev) <> 'supported' then raise exception 'FAILED: support'; end if;
  if public.social_support(ev) <> 'already' then raise exception 'FAILED: double support'; end if;
  if (select support_count from public.social_feed() where event_id = ev) <> 1 then raise exception 'FAILED: support count'; end if;
  raise notice 'ok - one support per user per event';
  perform pg_temp.sub(b);
  if public.social_support(ev) <> 'not_allowed' then raise exception 'FAILED: self support'; end if;
  if (select support_count from public.social_feed() where event_id = ev and mine) <> 1 then raise exception 'FAILED: owner sees count'; end if;
  raise notice 'ok - owner sees the support count and cannot support themselves';
  perform pg_temp.sub(c);
  if (select count(*) from public.social_feed()) <> 0 then raise exception 'FAILED: non-friend sees bob feed'; end if;
  if public.social_support(ev) <> 'not_allowed' then raise exception 'FAILED: non-friend support'; end if;
  raise notice 'ok - non-friends see nothing and cannot support';
  -- turning sharing off hides past events
  perform pg_temp.sub(b);
  update public.social_profiles set share_activity = false where user_id = b::uuid;
  perform pg_temp.sub(a);
  if (select count(*) from public.social_feed()) <> 0 then raise exception 'FAILED: hidden after sharing off'; end if;
  raise notice 'ok - turning sharing off hides shared activity';
  perform pg_temp.sub(b);
  update public.social_profiles set share_activity = true where user_id = b::uuid;

  -- reports
  perform pg_temp.sub(a);
  if public.social_report(c::uuid, null, 'spam', 'test') <> 'reported' then raise exception 'FAILED: report friend'; end if;
  if public.social_report(a::uuid, null, 'spam') <> 'invalid' then raise exception 'FAILED: self report'; end if;
  if public.social_report(b::uuid, ev, 'nonsense') <> 'invalid' then raise exception 'FAILED: bad reason'; end if;
  if public.social_report(c::uuid, ev, 'spam') <> 'invalid' then raise exception 'FAILED: event of another user'; end if;
  begin
    perform count(*) from public.reports;
    raise exception 'FAILED: client read reports';
  exception when insufficient_privilege then
    raise notice 'ok - reports are write-only for clients';
  end;

  -- blocks
  perform pg_temp.sub(b);
  perform public.social_block(a::uuid);
  if (select count(*) from public.friendships) <> 0 then raise exception 'FAILED: block should end the friendship'; end if;
  perform pg_temp.sub(a);
  if (select count(*) from public.social_feed() where not mine) <> 0 then raise exception 'FAILED: blocked user sees feed'; end if;
  if public.social_send_request('bob_lifts') <> 'not_found' then raise exception 'FAILED: block revealed or request allowed'; end if;
  if public.social_support(ev) <> 'not_allowed' then raise exception 'FAILED: blocked user can support'; end if;
  if (select count(*) from public.blocks) <> 0 then raise exception 'FAILED: blocked user sees the block'; end if;
  raise notice 'ok - block ends the friendship, hides everything and is not revealed';
  perform pg_temp.sub(b);
  if (select count(*) from public.social_blocked_users()) <> 1 then raise exception 'FAILED: blocker list'; end if;
  if public.social_send_request('alice_fit') <> 'not_found' then raise exception 'FAILED: blocker can request blocked'; end if;
  if public.social_report(a::uuid, null, 'harassment') <> 'reported' then raise exception 'FAILED: blocker can report'; end if;
  perform public.social_unblock(a::uuid);
  if public.social_send_request('alice_fit') <> 'sent' then raise exception 'FAILED: request after unblock'; end if;
  perform public.social_remove_friend(a::uuid);
  if (select count(*) from public.friendships) <> 0 then raise exception 'FAILED: cancel request'; end if;
  raise notice 'ok - unblock, request and cancel';

  perform set_config('role', 'postgres', true);
  select count(*) into n from public.reports;
  if n <> 2 then raise exception 'FAILED: expected 2 reports, got %', n; end if;
  raise notice 'ok - reports stored for moderation';
end $$;
delete from auth.users where id = '33333333-3333-3333-3333-333333333333';
select pg_temp.check((select count(*) from public.social_profiles) = 2 and (select count(*) from public.reports where reported_user_id = '33333333-3333-3333-3333-333333333333') = 0,
  'deleting an account removes its social data');

-- 9ze. Friendly Rivalry: both opt in, friends only, server compares posted records (same exercise,
-- same rep band, e1RM), phrase ids only, limits, mute never revealed, block hides, anon locked out.
do $$
declare
  a constant text := '11111111-1111-1111-1111-111111111111';
  b constant text := '22222222-2222-2222-2222-222222222222';
  n integer;
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.social_send_rivalry(b::uuid, 'barbell_bench_press', 'p1');
    raise exception 'FAILED: anon could send a rivalry';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot send rivalries';
  end;

  -- friends again, both sharing
  perform pg_temp.sub(a);
  update public.social_profiles set share_activity = true where user_id = a::uuid;
  perform public.social_send_request('bob_lifts');
  perform pg_temp.sub(b);
  perform public.social_send_request('alice_fit');
  -- records: alice 80x5 (e1RM 93.3) and 60x10; bob 75x5 (e1RM 87.5)
  perform pg_temp.sub(a);
  perform public.social_share_activity('record:ra1:barbell_bench_press', 'record', '{"exerciseId":"barbell_bench_press","weightKg":80,"reps":5}', now());
  perform public.social_share_activity('record:ra2:barbell_back_squat', 'record', '{"exerciseId":"barbell_back_squat","weightKg":60,"reps":10}', now());
  perform pg_temp.sub(b);
  perform public.social_share_activity('record:rb1:barbell_bench_press', 'record', '{"exerciseId":"barbell_bench_press","weightKg":75,"reps":5}', now());
  perform public.social_share_activity('record:rb2:barbell_back_squat', 'record', '{"exerciseId":"barbell_back_squat","weightKg":100,"reps":3}', now());

  perform pg_temp.sub(a);
  if public.social_send_rivalry(b::uuid, 'barbell_bench_press', 'p1') <> 'not_allowed' then raise exception 'FAILED: rivalry without opt-in'; end if;
  update public.social_profiles set rivalry_opt_in = true where user_id = a::uuid;
  if (select count(*) from public.social_rivalry_targets()) <> 0 then raise exception 'FAILED: target without their opt-in'; end if;
  if public.social_send_rivalry(b::uuid, 'barbell_bench_press', 'p1') <> 'not_allowed' then raise exception 'FAILED: recipient did not opt in'; end if;
  raise notice 'ok - both people must opt in';
  perform pg_temp.sub(b);
  update public.social_profiles set rivalry_opt_in = true where user_id = b::uuid;
  perform pg_temp.sub(a);
  if (select array_agg(user_id) from public.social_rivalry_targets()) <> array[b::uuid] then raise exception 'FAILED: targets'; end if;
  raise notice 'ok - rivalry targets are opted-in friends';

  if public.social_send_rivalry(b::uuid, 'barbell_back_squat', 'p1') <> 'not_comparable' then raise exception 'FAILED: different rep bands compared'; end if;
  if public.social_send_rivalry(b::uuid, 'dumbbell_curl', 'p1') <> 'not_comparable' then raise exception 'FAILED: no records compared'; end if;
  raise notice 'ok - only the same exercise in the same rep band is compared';
  if public.social_send_rivalry(b::uuid, 'barbell_bench_press', 'Hola!') <> 'invalid' then raise exception 'FAILED: free text phrase'; end if;
  raise notice 'ok - only phrase ids, no free text';
  perform pg_temp.sub(b);
  if public.social_send_rivalry(a::uuid, 'barbell_bench_press', 'p1') <> 'not_comparable' then raise exception 'FAILED: weaker record could tease'; end if;
  raise notice 'ok - only the person ahead can tease';
  perform pg_temp.sub(a);
  if public.social_send_rivalry(b::uuid, 'barbell_bench_press', 'p2') <> 'sent' then raise exception 'FAILED: rivalry send'; end if;
  if public.social_send_rivalry(b::uuid, 'barbell_bench_press', 'p3') <> 'limit' then raise exception 'FAILED: weekly limit'; end if;
  raise notice 'ok - one tease per exercise per week';
  begin
    insert into public.rivalry_events (sender_id, recipient_id, exercise_id, sender_weight_kg, sender_reps, recipient_weight_kg, recipient_reps, phrase_id)
      values (a::uuid, b::uuid, 'x', 1, 1, 1, 1, 'p1');
    raise exception 'FAILED: client inserted a rivalry';
  exception when insufficient_privilege then
    raise notice 'ok - rivalries only through the function';
  end;

  perform pg_temp.sub(b);
  select count(*) into n from public.social_rivalries() where direction = 'received' and not seen and handle = 'alice_fit'
    and sender_weight_kg = 80 and sender_reps = 5 and recipient_weight_kg = 75 and recipient_reps = 5 and phrase_id = 'p2';
  if n <> 1 then raise exception 'FAILED: bob should see the tease with server-computed numbers'; end if;
  perform public.social_rivalries_seen();
  if exists (select 1 from public.social_rivalries() where not seen) then raise exception 'FAILED: seen'; end if;
  raise notice 'ok - recipient sees the tease with numbers from the server, marks it seen';

  -- mute: hidden for bob, never revealed to alice
  perform public.social_mute_rivalry(a::uuid, true);
  if (select count(*) from public.social_rivalries()) <> 0 then raise exception 'FAILED: muted tease still shown'; end if;
  if (select count(*) from public.social_rivalry_muted()) <> 1 then raise exception 'FAILED: mute list'; end if;
  perform pg_temp.sub(a);
  begin
    update public.rivalry_events set created_at = now() - interval '8 days' where sender_id = a::uuid;
    raise exception 'FAILED: client edited a rivalry';
  exception when insufficient_privilege then
    raise notice 'ok - clients cannot edit rivalries';
  end;
  perform set_config('role', 'postgres', true);
end $$;
update public.rivalry_events set created_at = now() - interval '8 days';
do $$
declare
  a constant text := '11111111-1111-1111-1111-111111111111';
  b constant text := '22222222-2222-2222-2222-222222222222';
begin
  perform pg_temp.sub(a);
  if public.social_send_rivalry(b::uuid, 'barbell_bench_press', 'p1') <> 'sent' then raise exception 'FAILED: muted send must look sent'; end if;
  perform set_config('role', 'postgres', true);
  if (select count(*) from public.rivalry_events where created_at > now() - interval '1 day') <> 0 then raise exception 'FAILED: muted tease stored'; end if;
  raise notice 'ok - mute is never revealed and stores nothing';
  perform pg_temp.sub(b);
  perform public.social_mute_rivalry(a::uuid, false);
  perform public.social_block(a::uuid);
  perform pg_temp.sub(a);
  if public.social_send_rivalry(b::uuid, 'barbell_bench_press', 'p1') <> 'not_allowed' then raise exception 'FAILED: rivalry after block'; end if;
  if (select count(*) from public.social_rivalries()) <> 0 then raise exception 'FAILED: rivalries visible after block'; end if;
  raise notice 'ok - block stops rivalries and hides them';
  perform pg_temp.sub(b);
  perform public.social_unblock(a::uuid);
  perform set_config('role', 'postgres', true);
end $$;

-- 9zf. Moderation: admins only, auto-hide at 3 different reporters, dismiss / hide / suspend,
-- suspension survives re-creating the profile, hidden posts and suspended people leave the feed.
insert into auth.users (id, email) values
  ('33333333-3333-3333-3333-333333333333', 'carol@example.test'),
  ('44444444-4444-4444-4444-444444444444', 'dave@example.test'),
  ('55555555-5555-5555-5555-555555555555', 'erin@example.test');
insert into public.app_admins (user_id) values ('55555555-5555-5555-5555-555555555555');
update public.reports set status = 'reviewed'; -- start this section with no open reports
do $$
declare
  a constant text := '11111111-1111-1111-1111-111111111111';
  b constant text := '22222222-2222-2222-2222-222222222222';
  c constant text := '33333333-3333-3333-3333-333333333333';
  d constant text := '44444444-4444-4444-4444-444444444444';
  admin constant text := '55555555-5555-5555-5555-555555555555';
  ev uuid;
  ev2 uuid;
  rid uuid;
  n integer;
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.admin_is_admin();
    raise exception 'FAILED: anon called admin_is_admin';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot call admin functions';
  end;

  -- carol and dave: profiles; alice, carol, dave friends with bob
  perform pg_temp.sub(c);
  insert into public.social_profiles (handle) values ('carol_mod');
  perform pg_temp.sub(d);
  insert into public.social_profiles (handle) values ('dave_mod');
  foreach rid in array array[a::uuid, c::uuid, d::uuid] loop
    perform pg_temp.sub(rid::text);
    perform public.social_send_request('bob_lifts');
  end loop;
  perform pg_temp.sub(b);
  perform public.social_send_request('alice_fit');
  perform public.social_send_request('carol_mod');
  perform public.social_send_request('dave_mod');
  perform public.social_share_activity('workout:mod1', 'workout', '{"name":"Rude name"}', now() - interval '1 hour');
  perform public.social_share_activity('workout:mod2', 'workout', '{"name":"Fine"}', now() - interval '2 hours');
  select id into ev from public.activity_events where source_key = 'workout:mod1';
  select id into ev2 from public.activity_events where source_key = 'workout:mod2';

  -- non-admins
  perform pg_temp.sub(a);
  if public.admin_is_admin() then raise exception 'FAILED: alice is not an admin'; end if;
  begin
    perform count(*) from public.admin_open_reports();
    raise exception 'FAILED: non-admin listed reports';
  exception when insufficient_privilege then
    raise notice 'ok - non-admins cannot list reports';
  end;
  begin
    perform public.admin_moderate(gen_random_uuid(), 'dismiss');
    raise exception 'FAILED: non-admin moderated';
  exception when insufficient_privilege then
    raise notice 'ok - non-admins cannot moderate';
  end;
  begin
    perform count(*) from public.app_admins;
    raise exception 'FAILED: client read app_admins';
  exception when insufficient_privilege then
    raise notice 'ok - admin list is not readable';
  end;
  begin
    perform count(*) from public.social_suspensions;
    raise exception 'FAILED: client read suspensions';
  exception when insufficient_privilege then
    raise notice 'ok - suspensions are not readable';
  end;

  -- auto-hide at 3 different reporters (same person twice counts once)
  perform public.social_report(b::uuid, ev, 'inappropriate', '');
  perform public.social_report(b::uuid, ev, 'inappropriate', 'again');
  perform pg_temp.sub(c);
  perform public.social_report(b::uuid, ev, 'harassment', '');
  perform pg_temp.sub(a);
  if not exists (select 1 from public.social_feed() where event_id = ev) then raise exception 'FAILED: hidden too early'; end if;
  perform pg_temp.sub(d);
  perform public.social_report(b::uuid, ev, 'spam', '');
  perform pg_temp.sub(a);
  if exists (select 1 from public.social_feed() where event_id = ev) then raise exception 'FAILED: not auto-hidden'; end if;
  if public.social_support(ev) <> 'not_allowed' then raise exception 'FAILED: support on hidden post'; end if;
  perform pg_temp.sub(b);
  if not exists (select 1 from public.social_feed() where event_id = ev) then raise exception 'FAILED: owner should still see own post'; end if;
  raise notice 'ok - 3 different reporters hide a post for friends';

  -- admin: list, dismiss (unhides auto-hidden)
  perform pg_temp.sub(admin);
  if not public.admin_is_admin() then raise exception 'FAILED: admin not recognised'; end if;
  if public.admin_open_report_count() <> 4 then raise exception 'FAILED: open count'; end if;
  select report_id, event_reporters into rid, n from public.admin_open_reports() where event_id = ev limit 1;
  if n <> 3 then raise exception 'FAILED: distinct reporters %', n; end if;
  if public.admin_moderate(rid, 'dismiss') <> 'done' then raise exception 'FAILED: dismiss'; end if;
  if public.admin_open_report_count() <> 0 then raise exception 'FAILED: dismiss should close all reports on the post'; end if;
  perform pg_temp.sub(a);
  if not exists (select 1 from public.social_feed() where event_id = ev) then raise exception 'FAILED: dismiss should show the post again'; end if;
  raise notice 'ok - admin lists and dismisses; the post comes back';

  -- hide by admin is permanent
  perform public.social_report(b::uuid, ev, 'inappropriate', '');
  perform pg_temp.sub(admin);
  select report_id into rid from public.admin_open_reports() limit 1;
  if public.admin_moderate(rid, 'hide') <> 'done' then raise exception 'FAILED: hide'; end if;
  perform pg_temp.sub(a);
  if exists (select 1 from public.social_feed() where event_id = ev) then raise exception 'FAILED: admin hide'; end if;
  raise notice 'ok - admin hides a post';

  -- user report -> suspend
  perform public.social_report(b::uuid, null, 'harassment', 'insults');
  perform pg_temp.sub(admin);
  select report_id into rid from public.admin_open_reports() limit 1;
  if public.admin_moderate(rid, 'hide') <> 'invalid' then raise exception 'FAILED: hide without a post'; end if;
  if public.admin_moderate(rid, 'suspend') <> 'done' then raise exception 'FAILED: suspend'; end if;
  perform pg_temp.sub(a);
  if exists (select 1 from public.social_feed() where not mine) then raise exception 'FAILED: suspended posts visible'; end if;
  if public.social_support(ev2) <> 'not_allowed' then raise exception 'FAILED: support a suspended person'; end if;
  perform pg_temp.sub(b);
  if public.social_share_activity('workout:mod3', 'workout', '{"name":"x"}', now()) <> 'suspended' then raise exception 'FAILED: suspended share'; end if;
  if public.social_send_request('alice_fit') <> 'suspended' then raise exception 'FAILED: suspended request'; end if;
  delete from public.social_profiles where user_id = b::uuid;
  insert into public.social_profiles (handle, share_activity) values ('bob_lifts', true);
  if public.social_share_activity('workout:mod4', 'workout', '{"name":"x"}', now()) <> 'suspended' then raise exception 'FAILED: re-created profile escaped suspension'; end if;
  perform pg_temp.sub(c);
  if public.social_send_request('bob_lifts') <> 'not_found' then raise exception 'FAILED: request to a suspended person'; end if;
  raise notice 'ok - suspension stops posting, requests and support, and survives re-creating the profile';
  perform set_config('role', 'postgres', true);
end $$;
delete from public.social_suspensions;
delete from auth.users where id in ('33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444', '55555555-5555-5555-5555-555555555555');

-- 9zg. Security hardening (2026-12-22): no client EXECUTE on trigger helpers; equipment size cap
do $$
declare cname text;
begin
  if has_function_privilege('anon', 'public.set_server_updated_at()', 'execute')
     or has_function_privilege('authenticated', 'public.skip_stale_update()', 'execute')
     or has_function_privilege('anon', 'public.enforce_adult_profile()', 'execute') then
    raise exception 'FAILED: trigger helpers executable by clients';
  end if;
  raise notice 'ok - trigger helpers are not executable by clients';
  begin
    insert into public.training_preferences (user_id, equipment) values ('11111111-1111-1111-1111-111111111111', array_fill('dumbbell'::text, array[41]));
    raise exception 'FAILED: oversized equipment list accepted';
  exception when check_violation then
    get stacked diagnostics cname = constraint_name;
    if cname <> 'training_preferences_equipment_size' then raise exception 'FAILED: wrong check %', cname; end if;
    raise notice 'ok - oversized equipment list rejected';
  end;
end $$;

-- 9zh. Push notifications (prepared): tokens only via RPC and owned by the last registrant,
-- settings own-only, push_plan service-role only and respects settings, blocks and rivalry mutes.
insert into public.social_profiles (user_id, handle, display_name) values
  ('22222222-2222-2222-2222-222222222222', 'bob_push', 'Bob') on conflict (user_id) do nothing;
do $$
declare
  a constant text := '11111111-1111-1111-1111-111111111111';
  b constant text := '22222222-2222-2222-2222-222222222222';
  tok constant text := 'ExponentPushToken[abcdefghij0123456789]';
  req jsonb := jsonb_build_object('requester_id', b, 'addressee_id', a, 'status', 'pending');
  n integer;
begin
  perform set_config('role', 'anon', true);
  begin
    perform public.push_register(tok, 'ios');
    raise exception 'FAILED: anon registered a push token';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.sub(a);
  if public.push_register('not-a-token', 'ios') <> 'invalid' then raise exception 'FAILED: invalid token accepted'; end if;
  if public.push_register(tok, 'ios') <> 'registered' then raise exception 'FAILED: register'; end if;
  if (select count(*) from public.push_tokens) <> 1 then raise exception 'FAILED: own token not visible'; end if;
  begin
    insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[zzzzzzzzzzzzzz]', a::uuid, 'ios');
    raise exception 'FAILED: direct token insert';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.push_plan('friendships', 'INSERT', req);
    raise exception 'FAILED: client called push_plan';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.sub(b);
  if (select count(*) from public.push_tokens) <> 0 then raise exception 'FAILED: saw another user''s token'; end if;
  perform public.push_register(tok, 'android');
  perform pg_temp.sub(a);
  if (select count(*) from public.push_tokens) <> 0 then raise exception 'FAILED: token did not move to the last registrant'; end if;
  perform public.push_register(tok, 'ios');
  raise notice 'ok - push tokens: RPC only, own only, move to the last registrant';

  perform set_config('role', 'service_role', true);
  select count(*) into n from public.push_plan('friendships', 'INSERT', req) where kind = 'friend_request' and token = tok and actor_name <> '';
  if n <> 1 then raise exception 'FAILED: friend request push planned % times', n; end if;
  select count(*) into n from public.push_plan('friendships', 'UPDATE', jsonb_build_object('requester_id', a, 'addressee_id', b, 'status', 'accepted')) where kind = 'friend_accepted';
  if n <> 1 then raise exception 'FAILED: accepted push'; end if;
  select count(*) into n from public.push_plan('rivalry_events', 'INSERT', jsonb_build_object('id', gen_random_uuid(), 'sender_id', b, 'recipient_id', a));
  if n <> 1 then raise exception 'FAILED: rivalry push'; end if;
  if exists (select 1 from public.push_plan('friendships', 'DELETE', req)) then raise exception 'FAILED: delete planned'; end if;

  perform pg_temp.sub(a);
  insert into public.notification_settings (friend_requests) values (false);
  perform pg_temp.sub(b);
  if exists (select 1 from public.notification_settings) then raise exception 'FAILED: saw another user''s settings'; end if;
  perform set_config('role', 'service_role', true);
  if exists (select 1 from public.push_plan('friendships', 'INSERT', req)) then raise exception 'FAILED: opt-out ignored'; end if;
  if not exists (select 1 from public.push_plan('rivalry_events', 'INSERT', jsonb_build_object('id', gen_random_uuid(), 'sender_id', b, 'recipient_id', a))) then raise exception 'FAILED: other kinds should still be sent'; end if;
  perform set_config('role', 'postgres', true);
  insert into public.rivalry_mutes (muter_id, muted_id) values (a::uuid, b::uuid);
  perform set_config('role', 'service_role', true);
  if exists (select 1 from public.push_plan('rivalry_events', 'INSERT', jsonb_build_object('id', gen_random_uuid(), 'sender_id', b, 'recipient_id', a))) then raise exception 'FAILED: muted rivalry pushed'; end if;
  perform set_config('role', 'postgres', true);
  delete from public.rivalry_mutes where muter_id = a::uuid;
  update public.notification_settings set friend_requests = true where user_id = a::uuid;
  insert into public.blocks (blocker_id, blocked_id) values (a::uuid, b::uuid);
  perform set_config('role', 'service_role', true);
  if exists (select 1 from public.push_plan('friendships', 'INSERT', req)) then raise exception 'FAILED: blocked person pushed'; end if;
  perform set_config('role', 'postgres', true);
  delete from public.blocks where blocker_id = a::uuid;
  raise notice 'ok - push_plan respects opt-outs, rivalry mutes and blocks';
end $$;
delete from public.push_tokens;
delete from public.notification_settings;

-- 10. Account deletion cascades and only affects the caller
do $$
begin
  begin
    perform set_config('role', 'anon', true);
    perform public.delete_my_account();
    raise exception 'FAILED: anon could call delete_my_account';
  exception when insufficient_privilege then
    raise notice 'ok - anon cannot delete accounts';
  end;
  perform set_config('role', 'postgres', true);
end $$;
begin;
select pg_temp.as_user(:alice);
select public.delete_my_account();
commit;
select pg_temp.check((select count(*) from auth.users) = 1, 'only alice account deleted');
select pg_temp.check((select count(*) from public.workout_sessions) = 0 and (select count(*) from public.workout_sets) = 0
  and (select count(*) from public.consents) = 0 and (select count(*) from public.routines) = 0 and (select count(*) from public.diary_entries) = 0
  and (select count(*) from public.exercise_favorites) = 0 and (select count(*) from public.custom_exercises) = 0
  and (select count(*) from public.nutrition_goals) = 0 and (select count(*) from public.water_logs) = 0
  and (select count(*) from public.habits) = 0 and (select count(*) from public.habit_logs) = 0
  and (select count(*) from public.sleep_logs) = 0
  and (select count(*) from public.saved_meals) = 0 and (select count(*) from public.saved_meal_items) = 0
  and (select count(*) from public.custom_foods) = 0 and (select count(*) from public.body_logs) = 0
  and (select count(*) from public.recipes) = 0 and (select count(*) from public.recipe_ingredients) = 0
  and (select count(*) from public.shopping_items) = 0
  and (select count(*) from public.meal_plan_items) = 0
  and (select count(*) from public.pantry_items) = 0
  and (select count(*) from public.subscription_entitlements where user_id = :alice) = 0 and (select count(*) from public.revenuecat_events where user_id = :alice) = 0
  and (select count(*) from public.subscription_entitlements where user_id = :bob) = 1
  and (select count(*) from public.ai_usage_records where user_id = :alice) = 0 and (select count(*) from public.ai_usage_records where user_id = :bob) > 0
  and (select count(*) from public.rivalry_events) = 0
  and (select count(*) from public.social_profiles where user_id = :alice) = 0 and (select count(*) from public.social_profiles where user_id = :bob) = 1
  and (select count(*) from public.profiles) = 1, 'alice data cascaded away; bob intact');

select 'ALL RLS TESTS PASSED' as result;
