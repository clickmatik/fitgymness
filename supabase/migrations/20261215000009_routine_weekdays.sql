-- Weekly plan. Each routine stores the weekdays it is planned for as a bitmask
-- (bit 0 = Monday … bit 6 = Sunday; 0 = not planned). Optional: existing rows and
-- older app versions keep working unchanged.
alter table public.routines add column weekdays smallint not null default 0 check (weekdays between 0 and 127);
