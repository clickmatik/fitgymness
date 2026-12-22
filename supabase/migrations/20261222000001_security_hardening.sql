-- Security review 2026-12-22 (session 70): small hardening found by the review.
-- 1. Trigger-only helpers were executable by anon/authenticated through the default grants. They
--    cannot be called over the Data API (they return `trigger`), but nobody needs EXECUTE on them:
--    triggers only check EXECUTE when they are created (by the migration owner), not when they fire.
-- 2. training_preferences.equipment was the only client-writable text/array column without a size
--    limit. Equipment ids are short catalogue values; cap the list to stop oversized rows.

do $$
declare f text;
begin
  foreach f in array array['set_server_updated_at()', 'skip_stale_update()', 'enforce_adult_profile()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

alter table public.training_preferences
  add constraint training_preferences_equipment_size
  check (cardinality(equipment) <= 40 and octet_length(array_to_string(equipment, ',')) <= 1200);
