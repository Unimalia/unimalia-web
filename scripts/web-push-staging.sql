-- Apply only to the separate staging database; review with the database administrator.
begin;
create table if not exists public.web_push_devices (
  endpoint text primary key check (length(endpoint) <= 2048),
  user_id uuid not null references auth.users(id) on delete cascade,
  policy_version text not null,
  consented_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days',
  last_test_at timestamptz
);
alter table public.web_push_devices enable row level security;
revoke all on public.web_push_devices from anon, authenticated;
grant select,insert,update,delete on public.web_push_devices to service_role;
create index if not exists web_push_devices_owner_idx on public.web_push_devices(user_id);
create or replace function public.register_web_push_device(p_user_id uuid,p_endpoint text,p_policy_version text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
  delete from public.web_push_devices where user_id=p_user_id and expires_at<=now();
  if not exists(select 1 from public.web_push_devices where endpoint=p_endpoint and user_id=p_user_id)
     and (select count(*) from public.web_push_devices where user_id=p_user_id)>=5 then return false; end if;
  insert into public.web_push_devices(endpoint,user_id,policy_version)
    values(p_endpoint,p_user_id,p_policy_version)
    on conflict(endpoint) do update set policy_version=excluded.policy_version,consented_at=now(),expires_at=now()+interval '90 days'
    where web_push_devices.user_id=excluded.user_id;
  return found;
end; $$;
create or replace function public.claim_web_push_test(p_user_id uuid,p_endpoint text,p_policy_version text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.web_push_devices set last_test_at=now()
    where user_id=p_user_id and endpoint=p_endpoint and policy_version=p_policy_version and expires_at>now()
      and (last_test_at is null or last_test_at<now()-interval '1 minute');
  return found;
end; $$;
revoke all on function public.register_web_push_device(uuid,text,text) from public,anon,authenticated;
revoke all on function public.claim_web_push_test(uuid,text,text) from public,anon,authenticated;
grant execute on function public.register_web_push_device(uuid,text,text) to service_role;
grant execute on function public.claim_web_push_test(uuid,text,text) to service_role;
commit;
-- Schedule an authenticated maintenance job to delete expired rows daily before enabling production.
