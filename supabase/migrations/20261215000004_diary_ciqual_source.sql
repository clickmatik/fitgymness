-- Fitgymness — diary entries can come from the Anses-Ciqual food composition table. Mirrors on-device SQLite migration 6.
-- external_id = the Ciqual food code (digits), kept to cite the source and show where the values came from.

alter table public.diary_entries drop constraint diary_entries_source_check;
alter table public.diary_entries
  add constraint diary_entries_source_check check (source in ('manual', 'open_food_facts', 'ciqual'));

alter table public.diary_entries drop constraint diary_entries_external_id_check;
alter table public.diary_entries
  add constraint diary_entries_external_id_check check (
    (source = 'manual' and external_id is null)
    or (source = 'open_food_facts' and external_id is not null and external_id ~ '^[0-9]{4,24}$')
    or (source = 'ciqual' and external_id is not null and external_id ~ '^[0-9]{1,6}$')
  );
