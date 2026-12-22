-- Push notifications for Friends (session 71). PREPARED: nothing is sent until the Edge Function
-- `push-notify` is deployed with Database Webhooks, which needs a development/TestFlight build with
-- push credentials (Apple Developer account). Until then these tables only hold preferences.
--
-- * push_tokens: one row per device (Expo push token). Written only through push_register /
--   push_unregister; a token moves to whoever registers it last (shared phone, account switch).
-- * notification_settings: per-type opt-outs (everything on by default once a token exists).
-- * push_plan(): service-role only. Given a webhook row it returns who to notify, in which language,
--   with which display name, after checking preferences, blocks, rivalry mutes, suspensions and
--   hidden posts. The Edge Function only formats and sends.

create table public.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy "push_tokens: read own" on public.push_tokens for select to authenticated
  using (auth.uid() = user_id);
create policy "push_tokens: delete own" on public.push_tokens for delete to authenticated
  using (auth.uid() = user_id);
revoke all on public.push_tokens from anon;
revoke insert, update on public.push_tokens from authenticated;

create table public.notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  friend_requests boolean not null default true,
  supports boolean not null default true,
  rivalry boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.notification_settings enable row level security;
create policy "notification_settings: read own" on public.notification_settings for select to authenticated
  using (auth.uid() = user_id);
create policy "notification_settings: insert own" on public.notification_settings for insert to authenticated
  with check (auth.uid() = user_id);
create policy "notification_settings: update own" on public.notification_settings for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.notification_settings from anon;

create function public.push_register(p_token text, p_platform text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.social_require_uid();
begin
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$' or p_platform not in ('ios', 'android') then
    return 'invalid';
  end if;
  if (select count(*) from public.push_tokens where user_id = uid and token <> p_token) >= 10 then
    -- Keep the 9 most recent devices; drop the oldest.
    delete from public.push_tokens where token in (
      select token from public.push_tokens where user_id = uid and token <> p_token order by updated_at asc
      limit (select count(*) - 9 from public.push_tokens where user_id = uid and token <> p_token));
  end if;
  insert into public.push_tokens (token, user_id, platform) values (p_token, uid, p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  return 'registered';
end;
$$;

create function public.push_unregister(p_token text) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

-- Who gets which notification for a webhook row. kinds: friend_request, friend_accepted, support, rivalry.
create function public.push_plan(p_table text, p_type text, p_record jsonb)
returns table (token text, kind text, language text, actor_name text, ref_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  k text;
  actor uuid;
  target uuid;
  ref uuid;
begin
  if p_table = 'friendships' and p_type = 'INSERT' and p_record ->> 'status' = 'pending' then
    k := 'friend_request'; actor := (p_record ->> 'requester_id')::uuid; target := (p_record ->> 'addressee_id')::uuid;
  elsif p_table = 'friendships' and p_type = 'UPDATE' and p_record ->> 'status' = 'accepted' then
    k := 'friend_accepted'; actor := (p_record ->> 'addressee_id')::uuid; target := (p_record ->> 'requester_id')::uuid;
  elsif p_table = 'supports' and p_type = 'INSERT' then
    k := 'support'; actor := (p_record ->> 'supporter_id')::uuid; ref := (p_record ->> 'event_id')::uuid;
    select e.user_id into target from public.activity_events e where e.id = ref and e.hidden_at is null;
  elsif p_table = 'rivalry_events' and p_type = 'INSERT' then
    k := 'rivalry'; actor := (p_record ->> 'sender_id')::uuid; target := (p_record ->> 'recipient_id')::uuid;
    ref := (p_record ->> 'id')::uuid;
    if exists (select 1 from public.rivalry_mutes m where m.muter_id = target and m.muted_id = actor) then return; end if;
  else
    return;
  end if;
  if actor is null or target is null or actor = target
     or public.social_blocked_between(actor, target)
     or public.social_is_suspended(actor) then
    return;
  end if;
  if exists (
    select 1 from public.notification_settings s where s.user_id = target and not case k
      when 'friend_request' then s.friend_requests
      when 'friend_accepted' then s.friend_requests
      when 'support' then s.supports
      else s.rivalry end
  ) then
    return;
  end if;
  return query
    select t.token, k, coalesce(p.language, 'es'),
           coalesce(nullif(sp.display_name, ''), '@' || sp.handle, ''),
           ref
    from public.push_tokens t
    left join public.profiles p on p.id = target
    left join public.social_profiles sp on sp.user_id = actor
    where t.user_id = target;
end;
$$;

-- Called by the Edge Function when Expo says a token is no longer valid.
create function public.push_forget(p_tokens text[]) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.push_tokens where token = any (p_tokens);
$$;

revoke all on function public.push_register(text, text) from public, anon;
revoke all on function public.push_unregister(text) from public, anon;
grant execute on function public.push_register(text, text) to authenticated;
grant execute on function public.push_unregister(text) to authenticated;
revoke all on function public.push_plan(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.push_forget(text[]) from public, anon, authenticated;
grant execute on function public.push_plan(text, text, jsonb) to service_role;
grant execute on function public.push_forget(text[]) to service_role;
