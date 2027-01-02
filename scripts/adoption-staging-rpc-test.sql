-- Isolated staging only. psql -v listing=... -v adopter_one=... -v adopter_two=... -v shelter_member=... -v outsider=... -f scripts/adoption-staging-rpc-test.sql
-- Fresh synthetic listing/accounts; approved member must belong to its shelter. All writes roll back.
\set ON_ERROR_STOP on
begin;
select set_config('unimalia.test_listing', :'listing', true);
select set_config('unimalia.test_adopter_one', :'adopter_one', true);
select set_config('unimalia.test_adopter_two', :'adopter_two', true);
select set_config('unimalia.test_shelter_member', :'shelter_member', true);
select set_config('unimalia.test_outsider', :'outsider', true);
do $$
declare
 listing uuid:=current_setting('unimalia.test_listing')::uuid;
 a1 uuid:=current_setting('unimalia.test_adopter_one')::uuid;
 a2 uuid:=current_setting('unimalia.test_adopter_two')::uuid;
 member uuid:=current_setting('unimalia.test_shelter_member')::uuid;
 outsider uuid:=current_setting('unimalia.test_outsider')::uuid;
 shelter uuid; req1 uuid; req2 uuid; count_rows integer;
begin
 if (select count(distinct x) from unnest(array[a1,a2,member,outsider]) x)<>4 then raise exception 'Distinct fixture users required'; end if;
 select shelter_id into shelter from public.adoption_animals where id=listing and status='available';
 if shelter is null or exists(select 1 from public.adoption_applications where listing_id=listing) then raise exception 'Fresh synthetic listing required'; end if;
 if not exists(select 1 from public.adoption_shelter_memberships where shelter_id=shelter and user_id=member and revoked_at is null)
 or exists(select 1 from public.adoption_shelter_memberships where shelter_id=shelter and user_id in (a1,a2,outsider) and revoked_at is null) then raise exception 'Fixture membership invalid'; end if;
 req1:=public.adoption_create_application(a1,listing); req2:=public.adoption_create_application(a2,listing);
 if req1 is null or req2 is null or req1=req2 then raise exception 'Create failed'; end if;
 if public.adoption_create_application(a1,listing) is distinct from req1 then raise exception 'Duplicate not idempotent'; end if;
 if public.adoption_update_application(a1,req1,'applicant','approved') or public.adoption_update_application(outsider,req1,'shelter','reviewing') then raise exception 'Escalation'; end if;
 if not public.adoption_update_application(member,req1,'shelter','reviewing') or not public.adoption_update_application(member,req1,'shelter','approved') then raise exception 'Review failed'; end if;
 if not public.adoption_update_application(member,req2,'shelter','reviewing') or public.adoption_update_application(member,req2,'shelter','approved') then raise exception 'Multiple selected candidates'; end if;
 if not public.adoption_send_message(a1,req1,'applicant','Synthetic message') then raise exception 'Authorized message failed'; end if;
 if public.adoption_send_message(a2,req1,'applicant','Unexpected') or public.adoption_send_message(outsider,req1,'shelter','Unexpected') then raise exception 'Unauthorized message'; end if;
 select count(*) into count_rows from public.adoption_list_messages(a2,req1,'applicant');
 if count_rows<>0 then raise exception 'Message disclosure'; end if;
 select count(*) into count_rows from public.adoption_list_messages(member,req1,'shelter');
 if count_rows<>1 then raise exception 'Authorized read missing'; end if;
 update public.adoption_shelter_memberships set revoked_at=now() where shelter_id=shelter and user_id=member;
 select count(*) into count_rows from public.adoption_list_messages(member,req1,'shelter');
 if count_rows<>0 or public.adoption_update_application(member,req1,'shelter','declined') then raise exception 'Revoked member access'; end if;
 if not public.adoption_update_application(a1,req1,'applicant','withdrawn') or public.adoption_send_message(a1,req1,'applicant','Unexpected') then raise exception 'Withdrawal failed'; end if;
 raise notice 'Staging RPC checks passed; rolling back.';
end $$;
rollback;
