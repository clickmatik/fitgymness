-- Report moderation (founder decision 2026-12-20): admins review reports in the app
-- (dismiss, hide the post, suspend the person from Friends); a post reported by 3 different
-- people is hidden automatically until reviewed.
--
-- * Admins are listed in public.app_admins, which clients can neither read nor write; it is filled
--   by hand with the service role (never from the app). Every admin_* function checks it.
-- * Suspensions live in their own table (not on the profile), so deleting and re-creating a
--   social profile cannot escape one. A suspended person cannot request, post, support or tease,
--   and their posts disappear from friends' feeds.
-- * Hidden posts disappear from friends' feeds, cannot be supported and do not count for rivalry.

create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

create table public.social_suspensions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  report_id uuid references public.reports (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.social_suspensions enable row level security;
revoke all on public.social_suspensions from anon, authenticated;

alter table public.activity_events
  add column hidden_at timestamptz,
  add column hidden_by text check (hidden_by in ('auto', 'admin'));

create index reports_event_idx on public.reports (event_id) where event_id is not null;
create index reports_reported_user_idx on public.reports (reported_user_id);

create function public.app_is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = p_user)
$$;

create function public.social_is_suspended(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_suspensions where user_id = p_user)
$$;

revoke all on function public.app_is_admin(uuid) from public, anon, authenticated;
revoke all on function public.social_is_suspended(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Existing social functions, now honouring suspensions and hidden posts
-- (same signatures; the app's grants stay in place).
-- ---------------------------------------------------------------------------
create or replace function public.social_send_request(p_handle text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
  target uuid;
  existing public.friendships;
begin
  if not exists (select 1 from public.social_profiles where user_id = uid) then
    return 'no_profile';
  end if;
  select user_id into target from public.social_profiles where handle = ltrim(lower(trim(p_handle)), '@');
  if public.social_is_suspended(uid) then
    return 'suspended';
  end if;
  if target is null or public.social_blocked_between(uid, target) or public.social_is_suspended(target) then
    return 'not_found';
  end if;
  if target = uid then
    return 'self';
  end if;

  perform pg_advisory_xact_lock(hashtext('friendship:' || least(uid, target)::text || greatest(uid, target)::text));
  select * into existing from public.friendships
    where least(requester_id, addressee_id) = least(uid, target)
      and greatest(requester_id, addressee_id) = greatest(uid, target);

  if existing.id is not null then
    if existing.status = 'pending' and existing.addressee_id = uid then
      update public.friendships set status = 'accepted', updated_at = now() where id = existing.id;
      return 'accepted';
    end if;
    return 'already';
  end if;

  if (select count(*) from public.friendships where requester_id = uid and status = 'pending') >= 50 then
    return 'limit';
  end if;

  insert into public.friendships (requester_id, addressee_id) values (uid, target);
  return 'sent';
end;
$$;

create or replace function public.social_share_activity(p_source_key text, p_kind text, p_payload jsonb, p_occurred_at timestamptz) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
  allowed text[];
begin
  if public.social_is_suspended(uid) then
    return 'suspended';
  end if;
  if not coalesce((select share_activity from public.social_profiles where user_id = uid), false) then
    return 'sharing_off';
  end if;
  allowed := case p_kind
    when 'workout' then array['name', 'durationMin', 'exercises', 'sets']
    when 'record' then array['exerciseId', 'weightKg', 'reps']
    when 'achievement' then array['achievementId']
    when 'streak' then array['days']
    else null end;
  if allowed is null or p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or pg_column_size(p_payload) > 1024
     or exists (select 1 from jsonb_object_keys(p_payload) k where not (k = any (allowed)))
     or p_occurred_at is null or p_occurred_at > now() + interval '1 day'
     or p_source_key is null or char_length(p_source_key) not between 3 and 120 then
    return 'invalid';
  end if;
  if (select count(*) from public.activity_events where user_id = uid and created_at > now() - interval '1 day') >= 50 then
    return 'limit';
  end if;
  insert into public.activity_events (user_id, source_key, kind, payload, occurred_at)
    values (uid, p_source_key, p_kind, p_payload, p_occurred_at)
    on conflict (user_id, source_key) do nothing;
  if found then
    return 'shared';
  end if;
  return 'duplicate';
end;
$$;

create or replace function public.social_feed(p_before timestamptz default null, p_limit integer default 30)
returns table (
  event_id uuid, user_id uuid, handle text, display_name text, kind text, payload jsonb,
  occurred_at timestamptz, support_count integer, supported_by_me boolean, mine boolean
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.user_id, p.handle, p.display_name, e.kind, e.payload, e.occurred_at,
         (select count(*)::integer from public.supports s where s.event_id = e.id),
         exists (select 1 from public.supports s where s.event_id = e.id and s.supporter_id = auth.uid()),
         e.user_id = auth.uid()
  from public.activity_events e
  join public.social_profiles p on p.user_id = e.user_id
  where auth.uid() is not null
    and (e.user_id = auth.uid() or (p.share_activity and public.social_are_friends(auth.uid(), e.user_id)
         and e.hidden_at is null and not public.social_is_suspended(e.user_id)))
    and (p_before is null or e.occurred_at < p_before)
  order by e.occurred_at desc, e.id
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

create or replace function public.social_support(p_event uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
  owner uuid;
begin
  select e.user_id into owner
  from public.activity_events e
  join public.social_profiles p on p.user_id = e.user_id
  where e.id = p_event and p.share_activity and e.hidden_at is null;
  if owner is null or owner = uid or not public.social_are_friends(uid, owner)
     or public.social_is_suspended(uid) or public.social_is_suspended(owner) then
    return 'not_allowed';
  end if;
  insert into public.supports (event_id, supporter_id) values (p_event, uid) on conflict do nothing;
  if found then
    return 'supported';
  end if;
  return 'already';
end;
$$;

create or replace function public.social_report(p_user uuid, p_event uuid, p_reason text, p_note text default '') returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  if p_user is null or p_user = uid or p_reason not in ('spam', 'harassment', 'inappropriate', 'other')
     or char_length(coalesce(p_note, '')) > 500 then
    return 'invalid';
  end if;
  if not exists (
    select 1 from public.friendships
    where least(requester_id, addressee_id) = least(uid, p_user)
      and greatest(requester_id, addressee_id) = greatest(uid, p_user)
  ) and not exists (select 1 from public.blocks where blocker_id = uid and blocked_id = p_user) then
    return 'invalid';
  end if;
  if p_event is not null and not exists (select 1 from public.activity_events where id = p_event and user_id = p_user) then
    return 'invalid';
  end if;
  if (select count(*) from public.reports where reporter_id = uid and created_at > now() - interval '1 day') >= 20 then
    return 'invalid';
  end if;
  insert into public.reports (reporter_id, reported_user_id, event_id, reason, note)
    values (uid, p_user, p_event, p_reason, coalesce(p_note, ''));
  -- Three different people reporting the same post hide it until an admin reviews it.
  if p_event is not null
     and (select count(distinct reporter_id) from public.reports where event_id = p_event and status = 'open') >= 3 then
    update public.activity_events set hidden_at = now(), hidden_by = 'auto', updated_at = now()
      where id = p_event and hidden_at is null;
  end if;
  return 'reported';
end;
$$;

create or replace function public.rivalry_best(p_user uuid, p_exercise text, p_band integer)
returns table (weight_kg numeric, reps integer, e1rm numeric)
language sql stable security definer set search_path = '' as $$
  select w, r, w * (1 + r / 30.0)
  from (
    select (e.payload ->> 'weightKg')::numeric as w, (e.payload ->> 'reps')::integer as r
    from public.activity_events e
    where e.user_id = p_user and e.kind = 'record' and e.payload ->> 'exerciseId' = p_exercise and e.hidden_at is null
      and jsonb_typeof(e.payload -> 'weightKg') = 'number' and jsonb_typeof(e.payload -> 'reps') = 'number'
  ) x
  where w > 0 and w < 10000 and public.rivalry_band(r) = p_band
  order by w * (1 + r / 30.0) desc
  limit 1
$$;

create or replace function public.social_send_rivalry(p_recipient uuid, p_exercise text, p_phrase text) returns text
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
  if public.social_is_suspended(uid) or public.social_is_suspended(p_recipient)
     or not exists (select 1 from public.social_profiles where user_id = uid and rivalry_opt_in)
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

-- ---------------------------------------------------------------------------
-- Admin functions (each one refuses non-admins)
-- ---------------------------------------------------------------------------
create function public.admin_require() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  if not public.app_is_admin(uid) then
    raise exception 'Not an admin' using errcode = '42501';
  end if;
  return uid;
end;
$$;
revoke all on function public.admin_require() from public, anon, authenticated;

-- Lets the app decide whether to show the moderation screen (false for everyone else).
create function public.admin_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.app_is_admin(auth.uid())
$$;

create function public.admin_open_report_count() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_require();
  return (select count(*)::integer from public.reports where status = 'open');
end;
$$;

-- Open reports, oldest first, with what the admin needs to decide.
create function public.admin_open_reports()
returns table (
  report_id uuid, created_at timestamptz, reason text, note text,
  reporter_handle text, reported_user_id uuid, reported_handle text, reported_display_name text,
  event_id uuid, event_kind text, event_payload jsonb, event_hidden boolean,
  event_reporters integer, user_reporters integer, suspended boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_require();
  return query
  select r.id, r.created_at, r.reason, r.note,
         coalesce(rp.handle, ''), r.reported_user_id, coalesce(tp.handle, ''), coalesce(tp.display_name, ''),
         r.event_id, e.kind, e.payload, e.hidden_at is not null,
         case when r.event_id is null then 0 else (select count(distinct x.reporter_id)::integer from public.reports x where x.event_id = r.event_id) end,
         (select count(distinct x.reporter_id)::integer from public.reports x where x.reported_user_id = r.reported_user_id),
         public.social_is_suspended(r.reported_user_id)
  from public.reports r
  left join public.social_profiles rp on rp.user_id = r.reporter_id
  left join public.social_profiles tp on tp.user_id = r.reported_user_id
  left join public.activity_events e on e.id = r.event_id
  where r.status = 'open'
  order by r.created_at
  limit 200;
end;
$$;

-- p_action: dismiss | hide | suspend. Returns: done | not_found | invalid
-- dismiss: closes the report (and every open report on the same post, or on the same person when
--          there is no post) and shows the post again if it was hidden automatically.
-- hide:    hides the post for good and closes every open report on it.
-- suspend: suspends the person from Friends and closes every open report on them.
create function public.admin_moderate(p_report uuid, p_action text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.reports;
begin
  perform public.admin_require();
  select * into r from public.reports where id = p_report;
  if r.id is null then
    return 'not_found';
  end if;
  if p_action = 'dismiss' then
    if r.event_id is not null then
      update public.reports set status = 'dismissed', updated_at = now() where event_id = r.event_id and status = 'open';
      update public.activity_events set hidden_at = null, hidden_by = null, updated_at = now() where id = r.event_id and hidden_by = 'auto';
    else
      update public.reports set status = 'dismissed', updated_at = now() where reported_user_id = r.reported_user_id and event_id is null and status = 'open';
    end if;
    return 'done';
  elsif p_action = 'hide' then
    if r.event_id is null then
      return 'invalid';
    end if;
    update public.activity_events set hidden_at = coalesce(hidden_at, now()), hidden_by = 'admin', updated_at = now() where id = r.event_id;
    update public.reports set status = 'reviewed', updated_at = now() where event_id = r.event_id and status = 'open';
    return 'done';
  elsif p_action = 'suspend' then
    insert into public.social_suspensions (user_id, report_id) values (r.reported_user_id, r.id) on conflict do nothing;
    update public.reports set status = 'reviewed', updated_at = now() where reported_user_id = r.reported_user_id and status = 'open';
    return 'done';
  end if;
  return 'invalid';
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['admin_is_admin()', 'admin_open_report_count()', 'admin_open_reports()', 'admin_moderate(uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
