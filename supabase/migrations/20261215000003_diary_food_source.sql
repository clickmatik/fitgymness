-- Fitgymness — diary entries can come from Open Food Facts. Mirrors on-device SQLite migration 5.
-- external_id = the product barcode (digits), kept for ODbL attribution and to show the source.
-- A manual entry never has one; an Open Food Facts entry always has one.

alter table public.diary_entries drop constraint diary_entries_source_check;
alter table public.diary_entries
  add constraint diary_entries_source_check check (source in ('manual', 'open_food_facts'));

alter table public.diary_entries add column external_id text;
alter table public.diary_entries
  add constraint diary_entries_external_id_check check (
    (source = 'manual' and external_id is null)
    or (source = 'open_food_facts' and external_id is not null and external_id ~ '^[0-9]{4,24}$')
  );
