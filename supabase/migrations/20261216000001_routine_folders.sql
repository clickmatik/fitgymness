-- Routine folders. A routine may belong to a named folder ('' = no folder); folders are
-- just the distinct names, so renaming one updates its routines. Optional: existing rows
-- and older app versions keep working unchanged.
alter table public.routines add column folder text not null default '' check (char_length(folder) <= 40);
