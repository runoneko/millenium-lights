-- Fechas nuevas 2026-12-11 (México 2027: 21, 23 y 24 de abril). Una sola sentencia: sirve para el SQL Editor de Supabase.
-- Idempotente: no sobrescribe; falla si algo existente difiere.
do $seed$
begin
perform set_config('lock_timeout','5s',true);
perform set_config('statement_timeout','60s',true);
perform pg_advisory_xact_lock(hashtext('concert-operator-import'));
create temporary table ml_catalog_batch on commit drop as
select * from jsonb_to_recordset($ml_batch$[{"publicId":"ml-show-0058","provider":"official","externalId":"ml-show-0058","localDate":"2027-04-21","timezone":"America/Mexico_City","venueId":"mexico-city","venue":"Estadio GNP Seguros","city":"Mexico City","country":"MX","tour":"Into the Millennium – Homecoming: Live in Mexico City","aliases":"Ciudad de México","status":"scheduled","sourceUrl":"https://backstreetboys.com/events/","checkedAt":"2026-12-11","verified":true,"published":true,"review":"Official announcement (new shows added) checked against city and date on 2026-12-11"},{"publicId":"ml-show-0059","provider":"official","externalId":"ml-show-0059","localDate":"2027-04-23","timezone":"America/Mexico_City","venueId":"mexico-city","venue":"Estadio GNP Seguros","city":"Mexico City","country":"MX","tour":"Into the Millennium – Homecoming: Live in Mexico City","aliases":"Ciudad de México","status":"scheduled","sourceUrl":"https://backstreetboys.com/events/","checkedAt":"2026-12-11","verified":true,"published":true,"review":"Official announcement (new shows added) checked against city and date on 2026-12-11"},{"publicId":"ml-show-0060","provider":"official","externalId":"ml-show-0060","localDate":"2027-04-24","timezone":"America/Mexico_City","venueId":"mexico-city","venue":"Estadio GNP Seguros","city":"Mexico City","country":"MX","tour":"Into the Millennium – Homecoming: Live in Mexico City","aliases":"Ciudad de México","status":"scheduled","sourceUrl":"https://backstreetboys.com/events/","checkedAt":"2026-12-11","verified":true,"published":true,"review":"Official announcement (new shows added) checked against city and date on 2026-12-11"}]$ml_batch$::jsonb) as r(
 "publicId" text, provider text, "externalId" text, "venueId" text, venue text, city text, country text,
 tour text, aliases text, "localDate" date, "localTime" time, timezone text, label text, status text,
 "sourceUrl" text, "checkedAt" date, verified boolean, published boolean, review text
);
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
create temporary table ml_catalog_new on commit drop as
select b.* from ml_catalog_batch b where not exists (select from concert.shows s where s.public_id=b."publicId");
insert into concert.shows(public_id,venue_id,venue,city,country,tour,aliases,local_date,local_time,timezone,label,status,source_url,checked_at,verified,published)
select "publicId","venueId",venue,city,country,tour,coalesce(aliases,''),"localDate","localTime",timezone,label,status,"sourceUrl","checkedAt",verified,published from ml_catalog_new;
insert into concert.sources(provider,external_id,show_id)
select b.provider,b."externalId",s.id from ml_catalog_new b join concert.shows s on s.public_id=b."publicId";
insert into concert.audit(subject,action,reason)
select s.id,'create',b.review from ml_catalog_new b join concert.shows s on s.public_id=b."publicId";
raise notice 'batch=%, new=%', (select count(*) from ml_catalog_batch), (select count(*) from ml_catalog_new);
end $seed$;
