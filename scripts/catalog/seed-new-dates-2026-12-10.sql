-- Millennium Lights reviewed concert catalog. APPLY.
-- Run only against an isolated, migrated Supabase test project first.
-- No credentials, account changes, grants, schema changes, or write-gate changes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
select pg_advisory_xact_lock(hashtext('concert-operator-import'));
create temporary table ml_catalog_batch on commit drop as
select * from jsonb_to_recordset($ml_batch$[{"publicId":"ml-show-0057","provider":"official","externalId":"ml-show-0057","localDate":"2027-04-20","timezone":"America/Mexico_City","venueId":"mexico-city","venue":"Estadio GNP Seguros","city":"Mexico City","country":"MX","tour":"Into the Millennium – Homecoming: Live in Mexico City","aliases":"Ciudad de México","status":"scheduled","sourceUrl":"https://backstreetboys.com/events/","checkedAt":"2026-12-10","verified":true,"published":true,"review":"Official listing checked against city and date on 2026-12-10"},{"publicId":"ml-show-0054","provider":"official","externalId":"ml-show-0054","localDate":"2027-08-14","timezone":"Europe/London","venueId":"london","venue":"The O2","city":"London","country":"GB","tour":"Into the Millennium – Homecoming: Live in London","aliases":"","status":"scheduled","sourceUrl":"https://backstreetboys.com/events/","checkedAt":"2026-12-10","verified":true,"published":true,"review":"Official listing checked against city and date on 2026-12-10"},{"publicId":"ml-show-0055","provider":"official","externalId":"ml-show-0055","localDate":"2027-08-15","timezone":"Europe/London","venueId":"london","venue":"The O2","city":"London","country":"GB","tour":"Into the Millennium – Homecoming: Live in London","aliases":"","status":"scheduled","sourceUrl":"https://backstreetboys.com/events/","checkedAt":"2026-12-10","verified":true,"published":true,"review":"Official listing checked against city and date on 2026-12-10"},{"publicId":"ml-show-0056","provider":"official","externalId":"ml-show-0056","localDate":"2027-08-17","timezone":"Europe/London","venueId":"london","venue":"The O2","city":"London","country":"GB","tour":"Into the Millennium – Homecoming: Live in London","aliases":"","status":"scheduled","sourceUrl":"https://backstreetboys.com/events/","checkedAt":"2026-12-10","verified":true,"published":true,"review":"Official listing checked against city and date on 2026-12-10"}]$ml_batch$::jsonb) as r(
 "publicId" text, provider text, "externalId" text, "venueId" text, venue text, city text, country text,
 tour text, aliases text, "localDate" date, "localTime" time, timezone text, label text, status text,
 "sourceUrl" text, "checkedAt" date, verified boolean, published boolean, review text
);
do $guard$
begin
 if exists (select from ml_catalog_batch b join concert.sources x on x.provider=b.provider and x.external_id=b."externalId" join concert.shows s on s.id=x.show_id where s.public_id<>b."publicId") then
   raise exception 'Source identity conflict; rollback';
 end if;
 if exists (select from ml_catalog_batch b join concert.shows s on s.public_id=b."publicId"
   left join concert.sources x on x.show_id=s.id and x.provider=b.provider and x.external_id=b."externalId"
   where x.show_id is null or (s.venue_id,s.local_date,s.label,s.country,s.status,s.verified,s.published) is distinct from (b."venueId",b."localDate",b.label,b.country,b.status,b.verified,b.published)) then
   raise exception 'Existing show differs; review manually, no overwrite';
 end if;
 if exists (select from ml_catalog_batch b join concert.shows s on s.venue_id=b."venueId" and s.local_date=b."localDate" and s.public_id<>b."publicId" and (s.label is null or b.label is null or s.label=b.label)) then
   raise exception 'Overlapping performance; review manually';
 end if;
end $guard$;
create temporary table ml_catalog_new on commit drop as
select b.* from ml_catalog_batch b where not exists (select from concert.shows s where s.public_id=b."publicId");
insert into concert.shows(public_id,venue_id,venue,city,country,tour,aliases,local_date,local_time,timezone,label,status,source_url,checked_at,verified,published)
select "publicId","venueId",venue,city,country,tour,coalesce(aliases,''),"localDate","localTime",timezone,label,status,"sourceUrl","checkedAt",verified,published from ml_catalog_new;
insert into concert.sources(provider,external_id,show_id)
select b.provider,b."externalId",s.id from ml_catalog_new b join concert.shows s on s.public_id=b."publicId";
insert into concert.audit(subject,action,reason)
select s.id,'create',b.review from ml_catalog_new b join concert.shows s on s.public_id=b."publicId";
select (select count(*) from ml_catalog_batch) as reviewed_rows, (select count(*) from ml_catalog_new) as new_rows,
 (select count(*) from ml_catalog_batch)-(select count(*) from ml_catalog_new) as unchanged_rows;
commit;
