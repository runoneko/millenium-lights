begin;
create schema concert;
revoke all on schema concert from public, anon, authenticated, service_role;
create table concert.settings (
  singleton boolean primary key default true check(singleton),
  writes boolean not null default false
);
insert into concert.settings default values;

create function concert.fold(value text) returns text language sql immutable strict parallel safe
set search_path = '' as $$
 select translate(lower(normalize(value,NFD)), U&'\0300\0301\0302\0303\0304\0306\0307\0308\030A\030B\030C\0327\0328','')
$$;
create table concert.shows (
 id uuid primary key default gen_random_uuid(),
 public_id text not null unique check(public_id ~ '^[a-z0-9][a-z0-9-]{2,63}$'),
 artist text not null default 'Backstreet Boys' check(artist in ('Backstreet Boys','Local Test Artist')),
 venue_id text not null check(length(venue_id) between 1 and 120),
 venue text not null check(length(venue) between 1 and 160),
 city text not null check(length(city) between 1 and 100),
 country text not null check(country ~ '^[A-Z]{2}$'),
 aliases text not null default '' check(length(aliases)<=240),
 tour text check(length(tour) between 1 and 180),
 local_date date not null check(local_date between '1900-01-01' and '2199-12-31'),
 local_time time check(local_time < '24:00'),
 timezone text, label text check(length(label) between 1 and 80),
 status text not null check(status in ('scheduled','completed','postponed','cancelled','unconfirmed')),
 verified boolean not null default false, published boolean not null default false,
 source_url text not null check(source_url ~ '^https://[^/@[:space:]]+/' and length(source_url)<=1000),
 checked_at date not null,
 replacement_id uuid references concert.shows(id) check(replacement_id<>id),
 search tsvector generated always as (to_tsvector('simple',concert.fold(city||' '||venue||' '||coalesce(tour,'')||' '||aliases))) stored
);
create index concert_search on concert.shows using gin(search) where published and verified;
create index concert_calendar on concert.shows(status,local_date,local_time,public_id) where published and verified;
create table concert.sources (
 provider text not null, external_id text not null, show_id uuid not null references concert.shows,
 revision text, permission_ref text, check(provider<>'setlistfm' or permission_ref is not null), primary key(provider,external_id)
);
create table concert.audit (
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
 subject uuid not null, action text not null, reason text not null, previous_date date,
 operator_name text not null default session_user
);
create index concert_show_changes on concert.audit(subject,created_at desc) where action='show-correction';
create table concert.profiles (
 id uuid primary key references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 40 and name=btrim(name) and name !~ '[[:cntrl:]]|[^ ]@[^ ]+\.[^ ]'),
 name_status text not null default 'pending' check(name_status in ('pending','approved','rejected','hidden')),
 approved boolean generated always as (name_status='approved') stored, revision integer not null default 1,
 renamed timestamptz not null default now()
);
create table concert.attendance (
 actor uuid not null references concert.profiles on delete cascade,
 show_id uuid not null references concert.shows, intent text not null check(intent in ('attended','going')),
 visible boolean not null default false, entry uuid unique not null default gen_random_uuid(),
 saved timestamptz not null default now(), primary key(actor,show_id), unique(actor,show_id,intent)
);
create index concert_public_names on concert.attendance(show_id,intent,entry) where visible;
create table concert.favorites (
 actor uuid primary key, show_id uuid not null, intent text not null default 'attended' check(intent='attended'),
 foreign key(actor,show_id,intent) references concert.attendance(actor,show_id,intent) on delete cascade
);
create table concert.memories (
 actor uuid not null references concert.profiles on delete cascade, show_id uuid not null references concert.shows,
 entry uuid unique not null default gen_random_uuid(), revision integer not null default 1,
 body text not null check(length(body) between 1 and 500 and body !~ '[[:cntrl:]]'),
 status text not null default 'pending' check(status in ('pending','approved','rejected','hidden','draft')),
 approved_at timestamptz, primary key(actor,show_id)
);
create index concert_public_memories on concert.memories(show_id,entry) where status='approved';
create table concert.reports (
 actor uuid references auth.users on delete cascade, target uuid, reason text not null check(length(reason) between 1 and 200),
 created_at timestamptz not null default now(), primary key(actor,target)
);
create table concert.quota (
 actor uuid primary key references auth.users on delete cascade, started timestamptz not null, used int not null
);

-- A scheduled date of uncertain time closes to new plans at the start of its local day.
-- Even verified wall times never turn a plan into a completed performance.
create function concert.eligible(s concert.shows, moment timestamptz default now()) returns text
language sql stable set search_path='' as $$
 select case when s.verified and s.published then case
 when s.status='completed' then 'attended'
 when s.status='scheduled' and s.timezone is not null and
 (s.local_date>(moment at time zone s.timezone)::date or
 (s.local_date=(moment at time zone s.timezone)::date and s.local_time>(moment at time zone s.timezone)::time)) then 'going' end end
$$;
create function concert.project(s concert.shows) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('publicId',s.public_id,'artist',s.artist,'localDate',s.local_date,'localTime',to_char(s.local_time,'HH24:MI'),
 'timezone',s.timezone,'label',s.label,'venue',s.venue,'city',s.city,'country',s.country,'tour',s.tour,'status',s.status,
 'sourceUrl',s.source_url,'checkedAt',s.checked_at,'eligible',concert.eligible(s),'available',s.published and s.verified,
 'previousDate',(select a.previous_date from concert.audit a where a.subject=s.id and a.action='show-correction' and a.previous_date<>s.local_date order by a.created_at desc,a.id limit 1),
 'replacementId',(select r.public_id from concert.shows r where r.id=s.replacement_id and r.verified and r.published))
$$;
create function concert.correct_show() returns trigger language plpgsql set search_path='' as $$
begin
 if new.id<>old.id or new.public_id<>old.public_id then raise exception 'Immutable show identity'; end if;
 if concert.eligible(new) is distinct from 'attended' then
   insert into concert.audit(subject,action,reason)
     select new.id,'favorite-cleared','Catalog correction' from concert.favorites where show_id=new.id limit 1;
   delete from concert.favorites where show_id=new.id;
 end if;
 if (old.status,old.local_date,old.published,old.verified) is distinct from (new.status,new.local_date,new.published,new.verified) then
   insert into concert.audit(subject,action,reason,previous_date) values(new.id,'show-correction','Reviewed catalog change',old.local_date);
 end if;
 return new;
end $$;
create trigger concert_correction before update on concert.shows for each row execute function concert.correct_show();

create function public.concert_show(p_id text) returns jsonb language sql stable security definer set search_path='' as $$
 select concert.project(s) from concert.shows s where public_id=p_id and published and verified
$$;
-- Keys rotate each minute. Only the trusted gateway's last forwarded address is used.
create table concert.read_secret (singleton boolean primary key check(singleton), salt uuid not null);
insert into concert.read_secret values(true,gen_random_uuid());
create table concert.read_budget (bucket bytea primary key, expires timestamptz not null, used int not null);
create index concert_expired_budget on concert.read_budget(expires);
create function concert.take_read_budget(category text, maximum int) returns void language plpgsql volatile set search_path='' as $$
declare minute timestamptz:=date_trunc('minute',statement_timestamp()); k bytea; n int;
 headers jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
begin
 select sha256(convert_to(salt::text||category||minute::text||coalesce(auth.uid()::text,
   btrim(split_part(headers->>'x-forwarded-for',',',-1)),'local'),'UTF8')) into k from concert.read_secret;
 delete from concert.read_budget where bucket in (select bucket from concert.read_budget where expires<=minute limit 16);
 insert into concert.read_budget as b values(k,minute+interval '1 minute',1)
 on conflict(bucket) do update set used=b.used+1 returning used into n;
 if n>maximum then raise exception 'RATE_LIMITED' using errcode='PT429'; end if;
end $$;
create function public.concert_search(p_mode text, p_query text default '', p_year int default null,p_country text default null,
 p_cursor jsonb default null,p_limit int default 25) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare fingerprint text:=md5(jsonb_build_array(p_mode,p_query,p_year,p_country)::text); result jsonb;
begin
 if p_mode not in ('browse','upcoming') or p_mode is null or p_query is null or length(p_query)>120 or p_limit is null or p_limit not between 1 and 50
 or p_year not between 1900 and 2199 or p_country !~ '^[A-Z]{2}$' or
 (p_cursor is not null and (p_cursor->>'filter' is distinct from fingerprint or length(p_cursor::text)>260
 or coalesce(p_cursor->>'day','') !~ '^[0-9]{1,6}$' or coalesce(p_cursor->>'time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,6})?$|^24:00:00$'
 or coalesce(p_cursor->>'id','') !~ '^[a-z0-9][a-z0-9-]{2,63}$')) then raise exception 'INVALID_INPUT'; end if;
 perform concert.take_read_budget('search',180);
 with matches as (
 select s,case when p_mode='browse' then date '2200-01-01'-s.local_date else s.local_date-date '1900-01-01' end daykey,
 coalesce(s.local_time,'24:00') clockkey from concert.shows s where published and verified
 and (case when p_mode='browse' then status='completed' else status in ('scheduled','cancelled','postponed','unconfirmed') and local_date>=coalesce((now() at time zone timezone)::date,(now() at time zone 'UTC')::date) end)
 and (p_query='' or search @@ plainto_tsquery('simple',concert.fold(p_query)))
 and (p_country is null or country=p_country)
 and (p_year is null or local_date between make_date(p_year,1,1) and make_date(p_year,12,31))
 ), page as (select * from matches where p_cursor is null or (daykey,clockkey,(s).public_id)>
 ((p_cursor->>'day')::int,(p_cursor->>'time')::time,p_cursor->>'id')
 order by daykey,clockkey,(s).public_id limit p_limit+1),
 items as (select * from page order by daykey,clockkey,(s).public_id limit p_limit)
 select jsonb_build_object('items',coalesce(jsonb_agg(concert.project(s) order by daykey,clockkey,(s).public_id),'[]'),
 'next',case when (select count(*) from page)>p_limit then (select jsonb_build_object('filter',fingerprint,'day',daykey,'time',clockkey,'id',(s).public_id) from items order by daykey desc,clockkey desc,(s).public_id desc limit 1) end)
 into result from items;
 return result;
end $$;

create function public.concert_years(p_mode text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(y order by y desc),'[]') from (select distinct extract(year from local_date)::int y from concert.shows where verified and published and
 ((p_mode='browse' and status='completed') or (p_mode='upcoming' and status<>'completed' and local_date>=coalesce((now() at time zone timezone)::date,current_date)))) years
$$;
revoke all on function public.concert_years(text) from public,anon,authenticated,service_role;
grant execute on function public.concert_years(text) to anon,authenticated;

create function public.concert_public(p_id text,p_kind text,p_after uuid default null,p_limit int default 20)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare result jsonb;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 if p_kind is null or p_kind not in ('names','memories') or p_limit is null or p_limit not between 1 and 50 then raise exception 'INVALID_INPUT'; end if;
 perform concert.take_read_budget('public-list',600);
 with eligible as not materialized (
 select a.entry, jsonb_build_object('entry',a.entry,'name',p.name) item
 from concert.shows s join concert.attendance a on a.show_id=s.id and a.intent=concert.eligible(s)
 join concert.profiles p on p.id=a.actor and p.approved where s.public_id=p_id and a.visible and p_kind='names'
 union all
 select m.entry,jsonb_build_object('entry',m.entry,'name',p.name,'body',m.body,'approvedAt',m.approved_at)
 from concert.shows s join concert.memories m on m.show_id=s.id and m.status='approved'
 join concert.attendance a on (a.actor,a.show_id)=(m.actor,m.show_id) and a.intent='attended'
 join concert.profiles p on p.id=m.actor and p.approved
 where s.public_id=p_id and concert.eligible(s)='attended' and p_kind='memories'
 ), page as (select * from eligible where p_after is null or entry>p_after order by entry limit p_limit+1),
 items as (select * from page order by entry limit p_limit)
 select jsonb_build_object('count',(select count(*) from eligible),'items',coalesce(jsonb_agg(item order by entry),'[]'),
 'next',case when (select count(*) from page)>p_limit then (select entry from items order by entry desc limit 1) end)
 into result from items; return result;
end $$;

create function concert.own_item(who uuid,s concert.shows) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('show',case when s.published and s.verified then concert.project(s) else jsonb_build_object(
 'publicId',s.public_id,'localDate',s.local_date,'city',s.city,'country',s.country,'venue',s.venue,'status',s.status,'available',false,'eligible',null) end,'intent',a.intent,'visible',coalesce(a.visible,false),'favorite',f.actor is not null,
 'memory',case when m.actor is not null then jsonb_build_object('body',m.body,'status',m.status,'revision',m.revision) end)
 from (values(1)) dummy(n) left join concert.attendance a on a.actor=who and a.show_id=s.id
 left join concert.favorites f on f.actor=who and f.show_id=s.id left join concert.memories m on m.actor=who and m.show_id=s.id
$$;
create function public.concert_owner(p_id text default null,p_group text default 'attended',p_page int default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=auth.uid(); result jsonb;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 if who is null then raise exception 'AUTH_REQUIRED'; end if;
 if p_page is null or p_page not between 0 and 10000 or p_group is null or p_group not in ('upcoming','attended','unresolved') then raise exception 'INVALID_INPUT'; end if;
 with owned as materialized (
 select s,case when concert.eligible(s)=a.intent then case a.intent when 'going' then 'upcoming' else 'attended' end else 'unresolved' end grp
 from (select show_id from concert.attendance where actor=who union select show_id from concert.memories where actor=who) k
 join concert.shows s on s.id=k.show_id left join concert.attendance a on a.show_id=k.show_id and a.actor=who
 ), page as (select s from owned where grp=p_group order by case when grp='upcoming' then (s).local_date end,
 (s).local_date desc,(s).local_time,(s).public_id limit 25 offset p_page*25)
 select jsonb_build_object('profile',(select jsonb_build_object('name',name,'approved',approved,'status',name_status) from concert.profiles where id=who),
 'total',(select count(*) from owned where grp='attended'),'groupCount',(select count(*) from owned where grp=p_group),
 'allCount',(select count(*) from owned),'items',coalesce((select jsonb_agg(concert.own_item(who,s)) from page),'[]'),
 'favorite',(select concert.project(s) from concert.shows s join concert.favorites f on f.show_id=s.id where f.actor=who),
 'item',(select concert.own_item(who,s) from concert.shows s where s.public_id=p_id and ((s.published and s.verified) or exists(select from owned where (owned.s).id=s.id))))
 into result; return result;
end $$;
create function public.concert_change(p_op text,p_id text default null,p_intent text default null,p_visible boolean default null,
 p_text text default null,p_revision int default null,p_entry uuid default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=auth.uid(); s concert.shows; a concert.attendance; m concert.memories; profile concert.profiles;
 changed boolean:=false; used_count int;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 if who is null then raise exception 'AUTH_REQUIRED'; end if;
 if not coalesce((select writes from concert.settings where singleton for share),false) then raise exception 'FEATURE_DISABLED'; end if;
 if p_op is null or p_op not in ('profile','save','visibility','remove','favorite','memory','draft','delete-memory','report')
 or (p_op='profile' and p_id is not null)
 or (p_op in ('visibility','remove','save') and (p_intent is null or p_intent not in ('going','attended')))
 or length(p_text)>500 or length(p_id)>64 then raise exception 'INVALID_INPUT'; end if;
 if p_id is not null then
   select * into s from concert.shows where public_id=p_id for share;
   if s.id is null or (not (s.published and s.verified)
     and not exists(select from concert.attendance where actor=who and show_id=s.id)
     and not exists(select from concert.memories where actor=who and show_id=s.id))
   then raise exception 'NOT_FOUND'; end if;
 elsif p_op not in ('profile','favorite') then raise exception 'INVALID_INPUT'; end if;
 -- Per-actor rows also serialize the first profile creation. Independent fans do not share this lock.
 insert into concert.quota as q values(who,now(),1) on conflict(actor) do update
 set used=case when q.started<=now()-interval '1 minute' then 1 else q.used+1 end,
 started=case when q.started<=now()-interval '1 minute' then now() else q.started end returning used into used_count;
 if used_count>60 then raise exception 'RATE_LIMITED'; end if;
 select * into profile from concert.profiles where id=who for update;
 if p_op='profile' then
   p_text:=btrim(p_text);
   if p_text is null or length(p_text) not between 1 and 40 or p_text ~ '[[:cntrl:]]|[^ ]@[^ ]+\.[^ ]|https?://' then raise exception 'INVALID_INPUT'; end if;
   if profile.id is null then insert into concert.profiles(id,name) values(who,p_text); changed:=true;
   elsif profile.name<>p_text then
     if profile.renamed>now()-interval '1 minute' then raise exception 'RATE_LIMITED'; end if;
     update concert.profiles set name=p_text,name_status='pending',revision=revision+1,renamed=now() where id=who; changed:=true;
   end if;
 elsif profile.id is null then raise exception 'PROFILE_REQUIRED';
 else
   select * into a from concert.attendance where actor=who and show_id=s.id;
   select * into m from concert.memories where actor=who and show_id=s.id;
   case p_op
   when 'save' then
     if p_intent is null or p_intent not in ('attended','going') then raise exception 'INVALID_INPUT'; end if;
     if a.intent is distinct from p_intent then
       if concert.eligible(s) is distinct from p_intent or a.intent='attended' then raise exception 'SHOW_UNAVAILABLE'; end if;
       insert into concert.attendance(actor,show_id,intent) values(who,s.id,p_intent)
       on conflict(actor,show_id) do update set intent=excluded.intent,visible=false,saved=now(),entry=gen_random_uuid(); changed:=true;
     end if;
   when 'visibility' then
     if p_visible is null or a.actor is null or a.intent is distinct from p_intent then raise exception 'CONFLICT'; end if;
     if p_visible and concert.eligible(s) is distinct from a.intent then raise exception 'SHOW_UNAVAILABLE'; end if;
     update concert.attendance set visible=p_visible where actor=who and show_id=s.id and visible<>p_visible;
     changed:=found;
   when 'remove' then
     if a.actor is not null and a.intent is distinct from p_intent then raise exception 'CONFLICT'; end if;
     if a.actor is not null then
       update concert.memories set status='draft',revision=revision+1,approved_at=null where actor=who and show_id=s.id;
       delete from concert.attendance where actor=who and show_id=s.id; changed:=true;
     end if;
   when 'favorite' then
     if s.id is null then delete from concert.favorites where actor=who; changed:=found;
     else
       if a.intent is distinct from 'attended' or concert.eligible(s) is distinct from 'attended' then raise exception 'ATTENDANCE_REQUIRED'; end if;
       insert into concert.favorites as f(actor,show_id) values(who,s.id)
       on conflict(actor) do update set show_id=excluded.show_id where f.show_id<>excluded.show_id; changed:=found;
     end if;
   when 'memory' then
     if a.intent is distinct from 'attended' or concert.eligible(s) is distinct from 'attended' then raise exception 'ATTENDANCE_REQUIRED'; end if;
     p_text:=btrim(p_text);
     if p_text is null or length(p_text) not between 1 and 500 or p_text ~ '[[:cntrl:]]' then raise exception 'INVALID_INPUT'; end if;
     if m.body is distinct from p_text or m.status='draft' then
       if coalesce(m.revision,0) is distinct from p_revision then raise exception 'CONFLICT'; end if;
       insert into concert.memories as mem(actor,show_id,body) values(who,s.id,p_text)
       on conflict(actor,show_id) do update set body=excluded.body,status='pending',approved_at=null,revision=mem.revision+1; changed:=true;
     end if;
   when 'draft' then
     if m.status is distinct from 'draft' or m.revision is distinct from p_revision then raise exception 'CONFLICT'; end if;
     p_text:=btrim(p_text);
     if p_text is null or length(p_text) not between 1 and 500 or p_text ~ '[[:cntrl:]]' then raise exception 'INVALID_INPUT'; end if;
     update concert.memories set body=p_text,revision=revision+1 where actor=who and show_id=s.id and body<>p_text; changed:=found;
   when 'delete-memory' then
     if m.actor is not null and m.revision is distinct from p_revision then raise exception 'CONFLICT'; end if;
     delete from concert.memories where actor=who and show_id=s.id; changed:=found;
   when 'report' then
     if p_entry is null or length(btrim(p_text)) not between 1 and 200 or p_text is null then raise exception 'INVALID_INPUT'; end if;
     if not exists(select from concert.attendance t join concert.profiles pr on pr.id=t.actor and pr.approved
       where t.entry=p_entry and t.show_id=s.id and t.visible and t.intent=concert.eligible(s))
     and not exists(select from concert.memories mem join concert.profiles pr on pr.id=mem.actor and pr.approved
       join concert.attendance t using(actor,show_id) where mem.entry=p_entry and mem.show_id=s.id and mem.status='approved'
       and t.intent='attended' and concert.eligible(s)='attended') then raise exception 'NOT_FOUND'; end if;
     insert into concert.reports values(who,p_entry,p_text,now()) on conflict do nothing; changed:=found;
   end case;
 end if;
 return jsonb_build_object('ok',true,'changed',changed,'item',case when s.id is not null then concert.own_item(who,s) end,
 'favorite',(select sh.public_id from concert.favorites f join concert.shows sh on sh.id=f.show_id where f.actor=who));
end $$;

-- Runs under a trusted SQL operator. Never grant this function to the API roles.
create function concert.review(kind text,target uuid,expected int,decision text,reason text) returns void
language plpgsql set search_path='' as $$
declare s concert.shows; m concert.memories;
begin
 if decision not in ('approved','rejected','hidden') or decision is null or length(btrim(reason)) not between 1 and 240 or reason is null then raise exception 'INVALID_INPUT'; end if;
 if kind='name' then
   update concert.profiles set name_status=decision where id=target and revision=expected;
   if not found then raise exception 'CONFLICT'; end if;
 elsif kind='memory' then
   select sh.* into s from concert.shows sh join concert.memories mem on mem.show_id=sh.id where mem.entry=target for share of sh;
   perform 1 from concert.profiles p join concert.memories mem on mem.actor=p.id where mem.entry=target for update of p;
   select * into m from concert.memories where entry=target for update;
   if m.revision is distinct from expected or m.entry is null or m.status='draft' then raise exception 'CONFLICT'; end if;
   if decision='approved' and (concert.eligible(s) is distinct from 'attended' or not exists(select from concert.attendance where actor=m.actor and show_id=s.id and intent='attended')) then raise exception 'SHOW_UNAVAILABLE'; end if;
   update concert.memories set status=decision,approved_at=case when decision='approved' then now() end where entry=target;
 else raise exception 'INVALID_INPUT'; end if;
 insert into concert.audit(subject,action,reason) values(target,kind||'-'||decision,reason);
end $$;

revoke all on all tables in schema concert from public,anon,authenticated,service_role;
revoke all on all functions in schema concert from public,anon,authenticated,service_role;
do $$declare t record; begin
 for t in select tablename from pg_tables where schemaname='concert' loop
 execute format('alter table concert.%I enable row level security',t.tablename);
 end loop;
end$$;
revoke all on function public.concert_show(text),public.concert_search(text,text,int,text,jsonb,int),
 public.concert_public(text,text,uuid,int),public.concert_owner(text,text,int),
 public.concert_change(text,text,text,boolean,text,int,uuid) from public,anon,authenticated,service_role;
grant execute on function public.concert_show(text),public.concert_search(text,text,int,text,jsonb,int),
 public.concert_public(text,text,uuid,int) to anon,authenticated;
grant execute on function public.concert_owner(text,text,int),public.concert_change(text,text,text,boolean,text,int,uuid) to authenticated;
commit;
