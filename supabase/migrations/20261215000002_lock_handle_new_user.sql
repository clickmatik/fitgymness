-- handle_new_user() is the SECURITY DEFINER trigger function that creates a
-- profile row when an auth user is created. Supabase's default privileges made
-- it callable through the API (/rest/v1/rpc/handle_new_user) by anon and
-- authenticated (security advisors 0028/0029). It is only meant to run as a
-- trigger, and trigger execution does not check EXECUTE, so revoke it.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
