-- Read-only schema health check for the hosted project (run by .github/workflows/supabase-check.yml).
-- Reports structure only (tables, RLS, policies, triggers, privileges). NEVER selects user data:
-- the repository is public, so workflow logs are public too.
with expected(table_name) as (
  values ('profiles'), ('training_preferences'), ('consents'),
         ('workout_sessions'), ('workout_exercises'), ('workout_sets'),
         ('routines'), ('routine_exercises'), ('diary_entries'),
         ('exercise_favorites'), ('custom_exercises'), ('nutrition_goals'), ('water_logs'),
         ('habits'), ('habit_logs'), ('sleep_logs'), ('saved_meals'), ('saved_meal_items'), ('custom_foods'), ('body_logs'),
         ('recipes'), ('recipe_ingredients'), ('shopping_items'), ('meal_plan_items'), ('pantry_items'),
         ('subscription_entitlements'), ('ai_usage_records')
), info as (
  select e.table_name,
         c.oid,
         coalesce(c.relrowsecurity, false) as rls,
         (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = e.table_name) as policies,
         (select count(*) from pg_trigger g where g.tgrelid = c.oid and not g.tgisinternal) as triggers
  from expected e
  left join pg_class c on c.relname = e.table_name and c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
)
select table_name,
       oid is not null as present,
       rls,
       policies,
       triggers,
       case when oid is null then false else has_table_privilege('anon', oid, 'select') end as anon_can_read,
       case
         when oid is null then 'MISSING'
         when not rls then 'NO_RLS'
         when policies = 0 then 'NO_POLICIES'
         when has_table_privilege('anon', oid, 'select') then 'ANON_READ'
         else 'ok'
       end as status
from info
union all
select 'fn:' || f, to_regprocedure('public.' || f) is not null, null, null, null, null,
       case when to_regprocedure('public.' || f) is null then 'MISSING' else 'ok' end
from (values ('delete_my_account()'), ('skip_stale_update()'), ('set_server_updated_at()'), ('apply_revenuecat_event(text,text,uuid[],text,jsonb)'), ('reserve_ai_usage(uuid,uuid,text,boolean,integer,integer)')) as fns(f)
union all
-- Server-only table: RLS on and deliberately no policies (invisible to clients).
select 'server-only:revenuecat_events', to_regclass('public.revenuecat_events') is not null,
       coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.revenuecat_events')), false), null, null,
       case when to_regclass('public.revenuecat_events') is null then false else has_table_privilege('authenticated', to_regclass('public.revenuecat_events'), 'select') end,
       case when to_regclass('public.revenuecat_events') is null then 'MISSING'
            when not (select relrowsecurity from pg_class where oid = to_regclass('public.revenuecat_events')) then 'NO_RLS'
            when has_table_privilege('authenticated', to_regclass('public.revenuecat_events'), 'select') then 'CLIENT_READ'
            else 'ok' end
union all
select 'col:' || t || '.' || c, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = c),
       null, null, null, null,
       case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = c) then 'ok' else 'MISSING' end
from (values ('workout_exercises', 'superset_id'), ('routine_exercises', 'superset_id'),
             ('workout_sets', 'side'), ('custom_exercises', 'unilateral'),
             ('routines', 'weekdays'), ('routines', 'folder'),
             ('training_preferences', 'avoided_exercises'), ('training_preferences', 'diet'),
             ('training_preferences', 'allergens'), ('training_preferences', 'food_budget'),
             ('training_preferences', 'bedtime_minutes'), ('training_preferences', 'wake_minutes'),
             ('nutrition_goals', 'target_kcal'), ('water_logs', 'amount_ml'),
             ('training_preferences', 'water_goal_ml'), ('habits', 'paused'),
             ('habit_logs', 'log_date'), ('sleep_logs', 'quality'),
             ('saved_meal_items', 'external_id'), ('custom_foods', 'kcal_100g'), ('body_logs', 'weight_kg'),
             ('recipes', 'servings'), ('recipe_ingredients', 'kcal_100g'), ('shopping_items', 'checked'), ('meal_plan_items', 'servings'), ('pantry_items', 'expires_on'), ('subscription_entitlements', 'last_event_at')) as cols(t, c)
order by 1;
