-- Apply only to the separate staging database; review with the database administrator.
begin;
create table if not exists public.web_push_devices (
  endpoint text primary key check (length(endpoint) <= 2048),
  user_id uuid not null references auth.users(id) on delete cascade,
  policy_version text not null,
  consented_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days',
  account_updates boolean not null default false,
  local_province text,
  last_local_push_at timestamptz,
  last_local_report_at timestamptz,
  last_test_at timestamptz
);
alter table public.web_push_devices add column if not exists account_updates boolean not null default false;
alter table public.web_push_devices add column if not exists local_province text;
alter table public.web_push_devices add column if not exists last_local_push_at timestamptz;
alter table public.web_push_devices add column if not exists last_local_report_at timestamptz;
alter table public.web_push_devices enable row level security;
revoke all on public.web_push_devices from anon, authenticated;
grant select,insert,update,delete on public.web_push_devices to service_role;
create index if not exists web_push_devices_owner_idx on public.web_push_devices(user_id);
drop function if exists public.register_web_push_device(uuid,text,text);
create or replace function public.register_web_push_device(p_user_id uuid,p_endpoint text,p_policy_version text,p_account_updates boolean,p_local_province text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_account_updates is null or (not p_account_updates and p_local_province is null) or (p_local_province is not null and length(p_local_province) not between 2 and 80) then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
  delete from public.web_push_devices where user_id=p_user_id and expires_at<=now();
  if not exists(select 1 from public.web_push_devices where endpoint=p_endpoint and user_id=p_user_id)
     and (select count(*) from public.web_push_devices where user_id=p_user_id)>=5 then return false; end if;
  insert into public.web_push_devices(endpoint,user_id,policy_version,account_updates,local_province,last_local_report_at)
    values(p_endpoint,p_user_id,p_policy_version,p_account_updates,p_local_province,now())
    on conflict(endpoint) do update set policy_version=excluded.policy_version,consented_at=now(),expires_at=now()+interval '90 days',account_updates=excluded.account_updates,local_province=excluded.local_province,last_local_report_at=case when web_push_devices.local_province is distinct from excluded.local_province or web_push_devices.policy_version is distinct from excluded.policy_version then now() else web_push_devices.last_local_report_at end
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
revoke all on function public.register_web_push_device(uuid,text,text,boolean,text) from public,anon,authenticated;
revoke all on function public.claim_web_push_test(uuid,text,text) from public,anon,authenticated;
grant execute on function public.register_web_push_device(uuid,text,text,boolean,text) to service_role;
grant execute on function public.claim_web_push_test(uuid,text,text) to service_role;
-- Claims one recent public digest per opted-in device, at most once per 30 minutes.
-- Never returns animal data, address, name or report ID to the sender.
create index if not exists web_push_devices_local_idx on public.web_push_devices(local_province) where local_province is not null;
create or replace function public.claim_web_push_local_digest(p_policy_version text,p_limit integer)
returns table(endpoint text,user_id uuid,local_province text,consented_at timestamptz) language sql security invoker set search_path = '' as $
  with candidates as (
    select d.endpoint, latest.created_at as report_time
    from public.web_push_devices d
    cross join lateral (
      select max(p.created_at) as created_at
      from public.reports_public p
      join public.reports r on r.id=p.id
      where p.status='active' and r.status='active' and r.email_verified is true
        and p.type in ('lost','found','sighted')
        and lower(regexp_replace(btrim(p.province),'[[:space:]]+',' ','g'))=d.local_province
        and p.created_at>greatest(coalesce(d.last_local_report_at,d.consented_at),now()-interval '3 hours')
    ) latest
    where d.policy_version=p_policy_version and d.expires_at>now() and d.local_province is not null
      and (d.last_local_push_at is null or d.last_local_push_at<now()-interval '30 minutes')
      and latest.created_at is not null
    order by d.last_local_push_at nulls first,d.endpoint
    limit least(greatest(coalesce(p_limit,0),0),30)
    for update of d skip locked
  )
  update public.web_push_devices d set last_local_push_at=now(),last_local_report_at=c.report_time
    from candidates c where d.endpoint=c.endpoint
  returning d.endpoint,d.user_id,d.local_province,d.consented_at;
$;
revoke all on function public.claim_web_push_local_digest(text,integer) from public,anon,authenticated;
grant execute on function public.claim_web_push_local_digest(text,integer) to service_role;
commit;
