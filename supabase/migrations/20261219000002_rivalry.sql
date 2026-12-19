-- Friendly Rivalry (FITGYMNESS_MASTER §5.12): a friend can tease you when their posted record
-- beats your posted record on the SAME exercise in a compatible rep range.
--
-- Rules enforced here (never trusted from the client):
-- * Both people must turn it on (social_profiles.rivalry_opt_in, off by default) and be friends
--   (no block either way). The recipient can mute one sender; a mute is never revealed.
-- * Only lifted-weight records that both people chose to post (activity_events kind 'record')
--   are compared: same exercise id, same rep band (1-5, 6-12, 13-30), Epley estimated 1RM.
--   Never body weight, calories, appearance or weight loss.
-- * The message is a phrase id chosen from the app's fixed list (no free text, so no abuse).
-- * Limits: one tease per sender, recipient and exercise every 7 days; 10 per sender per day.

alter table public.social_profiles add column rivalry_opt_in boolean not null default false;

create table public.rivalry_events (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  exercise_id text not null check (char_length(exercise_id) between 1 and 80),
  sender_weight_kg numeric(6, 2) not null check (sender_weight_kg > 0),
  sender_reps integer not null check (sender_reps between 1 and 30),
  recipient_weight_kg numeric(6, 2) not null check (recipient_weight_kg > 0),
  recipient_reps integer not null check (recipient_reps between 1 and 30),
  phrase_id text not null check (phrase_id ~ '^[a-z0-9_]{1,30}$'),
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index rivalry_events_recipient_idx on public.rivalry_events (recipient_id, created_at desc);
create index rivalry_events_sender_idx on public.rivalry_events (sender_id, created_at desc);

alter table public.rivalry_events enable row level security;
create policy "rivalry_events: read own" on public.rivalry_events for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));
revoke all on public.rivalry_events from anon;
revoke insert, update, delete, truncate on public.rivalry_events from authenticated;

create table public.rivalry_mutes (
  muter_id uuid not null references auth.users (id) on delete cascade,
  muted_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  check (muter_id <> muted_id)
);

alter table public.rivalry_mutes enable row level security;
create policy "rivalry_mutes: read own" on public.rivalry_mutes for select to authenticated
  using ((select auth.uid()) = muter_id);
revoke all on public.rivalry_mutes from anon;
revoke insert, update, delete, truncate on public.rivalry_mutes from authenticated;

-- Rep band of a record: 1 = 1-5, 2 = 6-12, 3 = 13-30, null = not comparable.
create function public.rivalry_band(reps integer) returns integer
language sql immutable set search_path = '' as $$
  select case when reps between 1 and 5 then 1 when reps between 6 and 12 then 2 when reps between 13 and 30 then 3 else null end
$$;

-- Best posted record (highest Epley e1RM) of a user for an exercise in a rep band.
create function public.rivalry_best(p_user uuid, p_exercise text, p_band integer)
returns table (weight_kg numeric, reps integer, e1rm numeric)
language sql stable security definer set search_path = '' as $$
  select w, r, w * (1 + r / 30.0)
  from (
    select (e.payload ->> 'weightKg')::numeric as w, (e.payload ->> 'reps')::integer as r
    from public.activity_events e
    where e.user_id = p_user and e.kind = 'record' and e.payload ->> 'exerciseId' = p_exercise
      and jsonb_typeof(e.payload -> 'weightKg') = 'number' and jsonb_typeof(e.payload -> 'reps') = 'number'
  ) x
  where w > 0 and w < 10000 and public.rivalry_band(r) = p_band
  order by w * (1 + r / 30.0) desc
  limit 1
$$;

revoke all on function public.rivalry_band(integer) from public, anon, authenticated;
revoke all on function public.rivalry_best(uuid, text, integer) from public, anon, authenticated;

-- Friends who also have Friendly Rivalry on (empty when the caller has it off).
create function public.social_rivalry_targets() returns table (user_id uuid)
language sql stable security definer set search_path = '' as $$
  select p.user_id
  from public.social_profiles p
  join public.social_profiles me on me.user_id = auth.uid() and me.rivalry_opt_in
  where p.rivalry_opt_in and p.user_id <> auth.uid() and public.social_are_friends(auth.uid(), p.user_id)
$$;

-- Returns: sent | not_allowed | not_comparable | limit | invalid
-- A mute by the recipient answers "sent" and stores nothing, so it is never revealed.
create function public.social_send_rivalry(p_recipient uuid, p_exercise text, p_phrase text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
  band integer;
  mine record;
  theirs record;
  best_band integer;
  best_margin numeric;
  sw numeric; sr integer; rw numeric; rr integer;
begin
  if p_recipient is null or p_exercise is null or char_length(p_exercise) not between 1 and 80
     or p_phrase is null or p_phrase !~ '^[a-z0-9_]{1,30}$' then
    return 'invalid';
  end if;
  if not exists (select 1 from public.social_profiles where user_id = uid and rivalry_opt_in)
     or not exists (select 1 from public.social_profiles where user_id = p_recipient and rivalry_opt_in)
     or not public.social_are_friends(uid, p_recipient) then
    return 'not_allowed';
  end if;

  -- The band where the sender is ahead by the most (if any).
  for band in 1..3 loop
    select * into mine from public.rivalry_best(uid, p_exercise, band);
    select * into theirs from public.rivalry_best(p_recipient, p_exercise, band);
    if mine.e1rm is not null and theirs.e1rm is not null and mine.e1rm > theirs.e1rm
       and (best_margin is null or mine.e1rm - theirs.e1rm > best_margin) then
      best_band := band;
      best_margin := mine.e1rm - theirs.e1rm;
      sw := mine.weight_kg; sr := mine.reps; rw := theirs.weight_kg; rr := theirs.reps;
    end if;
  end loop;
  if best_band is null then
    return 'not_comparable';
  end if;

  perform pg_advisory_xact_lock(hashtext('rivalry:' || uid::text));
  if exists (select 1 from public.rivalry_events where sender_id = uid and recipient_id = p_recipient
               and exercise_id = p_exercise and created_at > now() - interval '7 days')
     or (select count(*) from public.rivalry_events where sender_id = uid and created_at > now() - interval '1 day') >= 10 then
    return 'limit';
  end if;
  if exists (select 1 from public.rivalry_mutes where muter_id = p_recipient and muted_id = uid) then
    return 'sent';
  end if;

  insert into public.rivalry_events (sender_id, recipient_id, exercise_id, sender_weight_kg, sender_reps, recipient_weight_kg, recipient_reps, phrase_id)
    values (uid, p_recipient, p_exercise, sw, sr, rw, rr, p_phrase);
  return 'sent';
end;
$$;

-- Teases received (and sent) by the caller, newest first, with the other person's names.
-- Received teases from people the caller blocked or muted are left out.
create function public.social_rivalries(p_limit integer default 30)
returns table (
  id uuid, direction text, user_id uuid, handle text, display_name text, exercise_id text,
  sender_weight_kg numeric, sender_reps integer, recipient_weight_kg numeric, recipient_reps integer,
  phrase_id text, seen boolean, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select r.id,
         case when r.recipient_id = auth.uid() then 'received' else 'sent' end,
         other.id, coalesce(p.handle, ''), coalesce(p.display_name, ''), r.exercise_id,
         r.sender_weight_kg, r.sender_reps, r.recipient_weight_kg, r.recipient_reps,
         r.phrase_id, r.seen_at is not null, r.created_at
  from public.rivalry_events r
  cross join lateral (select case when r.sender_id = auth.uid() then r.recipient_id else r.sender_id end as id) other
  left join public.social_profiles p on p.user_id = other.id
  where auth.uid() in (r.sender_id, r.recipient_id)
    and not public.social_blocked_between(r.sender_id, r.recipient_id)
    and not (r.recipient_id = auth.uid() and exists (select 1 from public.rivalry_mutes m where m.muter_id = auth.uid() and m.muted_id = r.sender_id))
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

-- Marks every received tease as seen.
create function public.social_rivalries_seen() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  update public.rivalry_events set seen_at = now(), updated_at = now() where recipient_id = uid and seen_at is null;
end;
$$;

create function public.social_mute_rivalry(p_user uuid, p_mute boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  if p_user is null or p_user = uid or not exists (select 1 from auth.users where id = p_user) then
    return;
  end if;
  if p_mute then
    insert into public.rivalry_mutes (muter_id, muted_id) values (uid, p_user) on conflict do nothing;
  else
    delete from public.rivalry_mutes where muter_id = uid and muted_id = p_user;
  end if;
end;
$$;

-- People whose teases the caller muted.
create function public.social_rivalry_muted() returns table (user_id uuid, handle text, display_name text)
language sql stable security definer set search_path = '' as $$
  select m.muted_id, coalesce(p.handle, ''), coalesce(p.display_name, '')
  from public.rivalry_mutes m
  left join public.social_profiles p on p.user_id = m.muted_id
  where m.muter_id = auth.uid()
  order by m.created_at desc
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'social_rivalry_targets()', 'social_send_rivalry(uuid, text, text)', 'social_rivalries(integer)',
    'social_rivalries_seen()', 'social_mute_rivalry(uuid, boolean)', 'social_rivalry_muted()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
