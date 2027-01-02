-- Isolated staging only. Verify adoption_animals.id, shelters.id and auth.users.id are UUIDs.
-- No production migrations or ownership/billing changes in this script.
begin;
create table if not exists public.adoption_shelter_memberships (
 shelter_id uuid not null references public.shelters(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 approved_at timestamptz not null default now(), revoked_at timestamptz,
 primary key(shelter_id,user_id)
);
create table if not exists public.adoption_applications (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.adoption_animals(id) on delete restrict,
 shelter_id uuid not null references public.shelters(id) on delete restrict,
 applicant_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'submitted' check(status in ('submitted','reviewing','approved','declined','withdrawn')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(listing_id,applicant_id)
);
create unique index if not exists adoption_one_approved on public.adoption_applications(listing_id) where status='approved';
create index if not exists adoption_applications_shelter_idx on public.adoption_applications(shelter_id,created_at desc);
create index if not exists adoption_applications_applicant_idx on public.adoption_applications(applicant_id,created_at desc);
create table if not exists public.adoption_application_messages (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.adoption_applications(id) on delete cascade,
 sender_id uuid references auth.users(id) on delete set null,
 sender_role text not null check(sender_role in ('applicant','shelter')),
 body text not null check(length(body) between 2 and 1000),
 created_at timestamptz not null default now()
);
create index if not exists adoption_messages_application_idx on public.adoption_application_messages(application_id,created_at);
create index if not exists adoption_messages_sender_idx on public.adoption_application_messages(sender_id,created_at);
alter table public.adoption_shelter_memberships enable row level security;
alter table public.adoption_applications enable row level security;
alter table public.adoption_application_messages enable row level security;
revoke all on public.adoption_shelter_memberships,public.adoption_applications,public.adoption_application_messages from public,anon,authenticated;
grant select,insert,update,delete on public.adoption_shelter_memberships,public.adoption_applications,public.adoption_application_messages to service_role;
-- Membership assignment/revocation is performed by an authorized administrator after verification.
-- No self-registration or user-editable metadata grants membership.
create or replace function public.adoption_create_application(p_user uuid,p_listing uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_shelter uuid; v_id uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,42));
 select a.shelter_id into v_shelter from public.adoption_animals a where a.id=p_listing and a.status='available' for update;
 if v_shelter is null or not exists(select 1 from public.adoption_shelter_memberships m where m.shelter_id=v_shelter and m.revoked_at is null) then return null; end if;
 if exists(select 1 from public.adoption_shelter_memberships m where m.shelter_id=v_shelter and m.user_id=p_user and m.revoked_at is null) then return null; end if;
 select id into v_id from public.adoption_applications where listing_id=p_listing and applicant_id=p_user;
 if v_id is not null then return v_id; end if;
 if exists(select 1 from public.adoption_applications where listing_id=p_listing and status='approved') then return null; end if;
 if (select count(*) from public.adoption_applications where applicant_id=p_user and created_at>now()-interval '24 hours')>=5 then return null; end if;
 insert into public.adoption_applications(listing_id,shelter_id,applicant_id) values(p_listing,v_shelter,p_user) returning id into v_id;
 return v_id;
end; $$;
create or replace function public.adoption_list_applications(p_user uuid,p_role text)
returns table(id uuid,listing_id uuid,animal_name text,status text,created_at timestamptz,updated_at timestamptz) language sql security invoker set search_path='' as $$
 select a.id,a.listing_id,l.name::text,a.status,a.created_at,a.updated_at
 from public.adoption_applications a join public.adoption_animals l on l.id=a.listing_id
 where (p_role='applicant' and a.applicant_id=p_user)
 or (p_role='shelter' and l.shelter_id=a.shelter_id and exists(select 1 from public.adoption_shelter_memberships m where m.shelter_id=a.shelter_id and m.user_id=p_user and m.revoked_at is null))
 order by a.updated_at desc limit 100;
$$;
create or replace function public.adoption_list_messages(p_user uuid,p_application uuid,p_role text)
returns table(id uuid,sender_role text,body text,created_at timestamptz) language sql security invoker set search_path='' as $$
 select msg.id,msg.sender_role,msg.body,msg.created_at
 from public.adoption_application_messages msg
 join public.adoption_applications a on a.id=msg.application_id
 join public.adoption_animals l on l.id=a.listing_id
 where a.id=p_application and ((p_role='applicant' and a.applicant_id=p_user)
 or (p_role='shelter' and l.shelter_id=a.shelter_id and exists(select 1 from public.adoption_shelter_memberships m where m.shelter_id=a.shelter_id and m.user_id=p_user and m.revoked_at is null)))
 order by msg.created_at desc,msg.id desc limit 100;
$$;
create or replace function public.adoption_update_application(p_user uuid,p_application uuid,p_role text,p_status text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.adoption_applications%rowtype; v_shelter uuid; v_listing uuid; v_listing_status text;
begin
 select listing_id into v_listing from public.adoption_applications where id=p_application;
 if v_listing is null then return false; end if;
 select l.shelter_id,l.status into v_shelter,v_listing_status from public.adoption_animals l where l.id=v_listing for update;
 select * into a from public.adoption_applications where id=p_application for update;
 if not found then return false; end if;
 if p_role='applicant' then
   if a.applicant_id<>p_user or p_status<>'withdrawn' or a.status not in ('submitted','reviewing','approved') then return false; end if;
 elsif p_role='shelter' then
   if v_shelter is distinct from a.shelter_id or not exists(select 1 from public.adoption_shelter_memberships m where m.shelter_id=a.shelter_id and m.user_id=p_user and m.revoked_at is null) then return false; end if;
   if not ((a.status='submitted' and p_status in ('reviewing','declined')) or (a.status='reviewing' and p_status in ('approved','declined')) or (a.status='approved' and p_status='declined')) then return false; end if;
   if p_status='approved' and (v_listing_status is distinct from 'available' or exists(select 1 from public.adoption_applications b where b.listing_id=a.listing_id and b.id<>a.id and b.status='approved')) then return false; end if;
 else return false;
 end if;
 update public.adoption_applications set status=p_status,updated_at=now() where id=a.id;
 return found;
end; $$;
create or replace function public.adoption_send_message(p_user uuid,p_application uuid,p_role text,p_body text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.adoption_applications%rowtype; v_shelter uuid; v_listing uuid;
begin
 if p_body is null or length(btrim(p_body)) not between 2 and 1000 then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,43));
 select listing_id into v_listing from public.adoption_applications where id=p_application;
 if v_listing is null then return false; end if;
 select l.shelter_id into v_shelter from public.adoption_animals l where l.id=v_listing for update;
 select * into a from public.adoption_applications where id=p_application for update;
 if not found or a.status not in ('submitted','reviewing','approved') or v_shelter is distinct from a.shelter_id then return false; end if;
 if p_role='applicant' then
   if a.applicant_id<>p_user or not exists(select 1 from public.adoption_shelter_memberships m where m.shelter_id=a.shelter_id and m.revoked_at is null) then return false; end if;
 elsif p_role='shelter' then
   if not exists(select 1 from public.adoption_shelter_memberships m where m.shelter_id=a.shelter_id and m.user_id=p_user and m.revoked_at is null) then return false; end if;
 else return false;
 end if;
 if (select count(*) from public.adoption_application_messages where sender_id=p_user and created_at>now()-interval '1 hour')>=10 then return false; end if;
 insert into public.adoption_application_messages(application_id,sender_id,sender_role,body) values(a.id,p_user,p_role,btrim(p_body));
 update public.adoption_applications set updated_at=now() where id=a.id;
 return true;
end; $$;
revoke all on function public.adoption_create_application(uuid,uuid),public.adoption_list_applications(uuid,text),public.adoption_list_messages(uuid,uuid,text),public.adoption_update_application(uuid,uuid,text,text),public.adoption_send_message(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.adoption_create_application(uuid,uuid),public.adoption_list_applications(uuid,text),public.adoption_list_messages(uuid,uuid,text),public.adoption_update_application(uuid,uuid,text,text),public.adoption_send_message(uuid,uuid,text,text) to service_role;
commit;
