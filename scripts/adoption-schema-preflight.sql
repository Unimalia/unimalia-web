-- READ ONLY. Use isolated staging; schema metadata only, no personal data.
begin transaction read only;
select table_name,column_name,data_type,udt_name,is_nullable
from information_schema.columns
where table_schema='public' and table_name in ('adoption_animals','shelters','animals','animal_access_grants','animal_owner_claims','subscriptions','adoption_shelter_memberships')
order by table_name,ordinal_position;
select table_name,constraint_name,constraint_type from information_schema.table_constraints
where table_schema='public' and table_name in ('adoption_animals','shelters','animals','animal_access_grants','animal_owner_claims','subscriptions')
order by table_name,constraint_type,constraint_name;
select c.relname as table_name,c.relrowsecurity as rls_enabled
from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('adoption_animals','shelters','animals','animal_access_grants','animal_owner_claims','subscriptions');
rollback;
