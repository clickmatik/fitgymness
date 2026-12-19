-- Social, first slice (FITGYMNESS_MASTER §5.12): social profile with a unique handle,
-- friend requests, friends list, opt-in activity sharing, a Support button (one per user
-- per event), block and report.
--
-- Privacy model:
-- * Nobody can browse users. A friend request needs the exact handle.
-- * Other users' profiles, the feed and support counts are only reachable through the
--   security-definer functions below, which honour friendships, blocks (either direction)
--   and the owner's "share activity" switch (off by default).
-- * Activity payloads are whitelisted per kind, so body weight, calories, photos or any
--   other health data can never be shared through this table.
-- * Online only: these tables are not part of the offline sync.

-- ---------------------------------------------------------------------------
-- Social profile (own row only; other users see it only through the functions)
-- ---------------------------------------------------------------------------
create table public.social_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  handle text not null check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (char_length(display_name) <= 40),
  share_activity boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index social_profiles_handle_key on public.social_profiles (handle);

alter table public.social_profiles enable row level security;
create policy "social_profiles: read own" on public.social_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "social_profiles: insert own" on public.social_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "social_profiles: update own" on public.social_profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "social_profiles: delete own" on public.social_profiles for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.social_profiles from anon;

-- ---------------------------------------------------------------------------
-- Friendships: one row per pair. Written only through the functions below.
-- ---------------------------------------------------------------------------
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  addressee_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index friendships_pair_key on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id);

alter table public.friendships enable row level security;
create policy "friendships: read own" on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
revoke all on public.friendships from anon;
revoke insert, update, delete, truncate on public.friendships from authenticated;

-- ---------------------------------------------------------------------------
-- Blocks: the blocker sees their own list; written only through the functions.
-- ---------------------------------------------------------------------------
create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;
create policy "blocks: read own" on public.blocks for select to authenticated
  using ((select auth.uid()) = blocker_id);
revoke all on public.blocks from anon;
revoke insert, update, delete, truncate on public.blocks from authenticated;

-- ---------------------------------------------------------------------------
-- Shared activity. source_key makes sharing idempotent ("workout:<session id>").
-- ---------------------------------------------------------------------------
create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_key text not null check (char_length(source_key) between 3 and 120),
  kind text not null check (kind in ('workout', 'record', 'achievement', 'streak')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 1024),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index activity_events_source_key on public.activity_events (user_id, source_key);
create index activity_events_user_occurred_idx on public.activity_events (user_id, occurred_at desc);

alter table public.activity_events enable row level security;
create policy "activity_events: read own" on public.activity_events for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "activity_events: delete own" on public.activity_events for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.activity_events from anon;
revoke insert, update, truncate on public.activity_events from authenticated;

-- ---------------------------------------------------------------------------
-- Support ("¡Ánimo!"): one per supporter per event (primary key = idempotency).
-- ---------------------------------------------------------------------------
create table public.supports (
  event_id uuid not null references public.activity_events (id) on delete cascade,
  supporter_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, supporter_id)
);
create index supports_supporter_idx on public.supports (supporter_id);

alter table public.supports enable row level security;
create policy "supports: read own" on public.supports for select to authenticated
  using ((select auth.uid()) = supporter_id);
revoke all on public.supports from anon;
revoke insert, update, delete, truncate on public.supports from authenticated;

-- ---------------------------------------------------------------------------
-- Reports: write-only for clients; reviewed by the team with the service role.
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reported_user_id uuid not null references auth.users (id) on delete cascade,
  event_id uuid references public.activity_events (id) on delete set null,
  reason text not null check (reason in ('spam', 'harassment', 'inappropriate', 'other')),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reporter_id <> reported_user_id)
);
create index reports_status_created_idx on public.reports (status, created_at);

alter table public.reports enable row level security;
-- No client policies: nobody can read reports from the app (not even their own).
revoke all on public.reports from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by clients)
-- ---------------------------------------------------------------------------
create function public.social_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  )
$$;

create function public.social_are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and least(requester_id, addressee_id) = least(a, b)
      and greatest(requester_id, addressee_id) = greatest(a, b)
  ) and not public.social_blocked_between(a, b)
$$;

create function public.social_require_uid() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  return uid;
end;
$$;

revoke all on function public.social_blocked_between(uuid, uuid) from public, anon, authenticated;
revoke all on function public.social_are_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.social_require_uid() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Friend requests
-- ---------------------------------------------------------------------------
-- Returns: sent | accepted (they had already asked you) | already | not_found | self | no_profile | limit
-- A blocked user (either direction) gets not_found, so a block is never revealed.
create function public.social_send_request(p_handle text) returns text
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
  if target is null or public.social_blocked_between(uid, target) then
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

-- Accept or decline a request addressed to you. Returns: accepted | declined | not_found
create function public.social_respond_request(p_friendship uuid, p_accept boolean) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
  row_id uuid;
begin
  select id into row_id from public.friendships
    where id = p_friendship and addressee_id = uid and status = 'pending';
  if row_id is null then
    return 'not_found';
  end if;
  if p_accept then
    update public.friendships set status = 'accepted', updated_at = now() where id = row_id;
    return 'accepted';
  end if;
  delete from public.friendships where id = row_id;
  return 'declined';
end;
$$;

-- Unfriend, or cancel / decline a pending request, with this user.
create function public.social_remove_friend(p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  delete from public.friendships
    where least(requester_id, addressee_id) = least(uid, p_user)
      and greatest(requester_id, addressee_id) = greatest(uid, p_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- Block / unblock. Blocking also ends any friendship or pending request.
-- ---------------------------------------------------------------------------
create function public.social_block(p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  if p_user is null or p_user = uid or not exists (select 1 from auth.users where id = p_user) then
    return;
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (uid, p_user) on conflict do nothing;
  delete from public.friendships
    where least(requester_id, addressee_id) = least(uid, p_user)
      and greatest(requester_id, addressee_id) = greatest(uid, p_user);
end;
$$;

create function public.social_unblock(p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  delete from public.blocks where blocker_id = uid and blocked_id = p_user;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lists
-- ---------------------------------------------------------------------------
-- Friends and pending requests of the caller. state: friend | incoming | outgoing
create function public.social_connections()
returns table (friendship_id uuid, user_id uuid, handle text, display_name text, state text, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id,
         other.id,
         coalesce(p.handle, ''),
         coalesce(p.display_name, ''),
         case when f.status = 'accepted' then 'friend'
              when f.addressee_id = auth.uid() then 'incoming'
              else 'outgoing' end,
         f.updated_at
  from public.friendships f
  cross join lateral (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
  ) other
  left join public.social_profiles p on p.user_id = other.id
  where auth.uid() in (f.requester_id, f.addressee_id)
    and not public.social_blocked_between(f.requester_id, f.addressee_id)
  order by f.updated_at desc
$$;

-- People the caller has blocked (to unblock them).
create function public.social_blocked_users()
returns table (user_id uuid, handle text, display_name text, blocked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.blocked_id, coalesce(p.handle, ''), coalesce(p.display_name, ''), b.created_at
  from public.blocks b
  left join public.social_profiles p on p.user_id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc
$$;

-- ---------------------------------------------------------------------------
-- Sharing activity
-- ---------------------------------------------------------------------------
-- Returns: shared | duplicate | sharing_off | invalid | limit
create function public.social_share_activity(p_source_key text, p_kind text, p_payload jsonb, p_occurred_at timestamptz) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
  allowed text[];
begin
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

-- The caller's own events plus those of friends who share activity, newest first.
create function public.social_feed(p_before timestamptz default null, p_limit integer default 30)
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
    and (e.user_id = auth.uid() or (p.share_activity and public.social_are_friends(auth.uid(), e.user_id)))
    and (p_before is null or e.occurred_at < p_before)
  order by e.occurred_at desc, e.id
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

-- ---------------------------------------------------------------------------
-- Support. Returns: supported | already | not_allowed
-- ---------------------------------------------------------------------------
create function public.social_support(p_event uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
  owner uuid;
begin
  select e.user_id into owner
  from public.activity_events e
  join public.social_profiles p on p.user_id = e.user_id
  where e.id = p_event and p.share_activity;
  if owner is null or owner = uid or not public.social_are_friends(uid, owner) then
    return 'not_allowed';
  end if;
  insert into public.supports (event_id, supporter_id) values (p_event, uid) on conflict do nothing;
  if found then
    return 'supported';
  end if;
  return 'already';
end;
$$;

create function public.social_unsupport(p_event uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  delete from public.supports where event_id = p_event and supporter_id = uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Report. Returns: reported | invalid. Only people you are connected with (or whose
-- event you can see) can be reported, so random ids cannot be probed.
-- ---------------------------------------------------------------------------
create function public.social_report(p_user uuid, p_event uuid, p_reason text, p_note text default '') returns text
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
  return 'reported';
end;
$$;

-- Client-callable functions: signed-in users only.
do $$
declare
  f text;
begin
  foreach f in array array[
    'social_send_request(text)', 'social_respond_request(uuid, boolean)', 'social_remove_friend(uuid)',
    'social_block(uuid)', 'social_unblock(uuid)', 'social_connections()', 'social_blocked_users()',
    'social_share_activity(text, text, jsonb, timestamptz)', 'social_feed(timestamptz, integer)',
    'social_support(uuid)', 'social_unsupport(uuid)', 'social_report(uuid, uuid, text, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
