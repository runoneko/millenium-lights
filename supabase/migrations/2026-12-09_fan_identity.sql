-- Additive, opt-in. No existing light data or existing RPC is rewritten.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
create table concert.identity_settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into concert.identity_settings default values;
create table concert.fan_profiles (
  actor uuid primary key references concert.profiles(id) on delete cascade,
  public_id uuid not null unique default gen_random_uuid(),
  visible boolean not null default false
);
create table concert.fan_lights (
  light_id text primary key references public.lights(id) on delete cascade,
  actor uuid not null references concert.profiles(id) on delete cascade,
  linked_at timestamptz not null default now()
);
create index fan_lights_actor on concert.fan_lights(actor);
create index fan_public_attended on concert.attendance(actor,saved desc,show_id) where visible and intent='attended';
alter table concert.identity_settings enable row level security;
alter table concert.fan_profiles enable row level security;
alter table concert.fan_lights enable row level security;
revoke all on concert.identity_settings,concert.fan_profiles,concert.fan_lights from public,anon,authenticated,service_role;

create function public.concert_identity_ready() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled from concert.identity_settings where singleton),false)
    and coalesce((select writes from concert.settings where singleton),false)
$$;
create function public.concert_identity_status() returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 if who is null then raise exception 'AUTH_REQUIRED'; end if;
 perform concert.take_read_budget('identity-owner',90);
 return jsonb_build_object('ready',public.concert_identity_ready(),
 'publicId',(select public_id from concert.fan_profiles where actor=who),
 'visible',coalesce((select visible from concert.fan_profiles where actor=who),false),
 'approved',coalesce((select approved from concert.profiles where id=who),false),
 'lights',coalesce((select jsonb_agg(jsonb_build_object('id',fl.light_id,'name',l.name,'status',l.status) order by fl.linked_at desc)
  from concert.fan_lights fl join public.lights l on l.id=fl.light_id where fl.actor=who),'[]'::jsonb));
end $$;

-- A link is explicit per light and requires its original random editing key, never the device id.
-- An existing link cannot be transferred to another account, even by retrying with a key.
create function public.concert_identity_change(p_op text,p_light text default null,p_token text default null,p_visible boolean default null)
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=auth.uid(); current_actor uuid;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 if who is null then raise exception 'AUTH_REQUIRED'; end if;
 if p_op is null or p_op not in ('link','unlink','visibility') then raise exception 'INVALID_INPUT'; end if;
 if p_op='visibility' then
   if p_visible is null or p_light is not null or p_token is not null then raise exception 'INVALID_INPUT'; end if;
 else
   if p_light is null or p_light !~ '^[a-z0-9]{6,16}$' or p_visible is not null then raise exception 'INVALID_INPUT'; end if;
 end if;
 -- Privacy withdrawals remain possible even when new writes are paused.
 if (p_op='link' or (p_op='visibility' and p_visible)) and not public.concert_identity_ready() then raise exception 'FEATURE_DISABLED'; end if;
 perform concert.take_read_budget('identity-write',30);
 perform 1 from concert.profiles where id=who for update;
 if not found then raise exception 'PROFILE_REQUIRED'; end if;
 if p_op='visibility' then
   insert into concert.fan_profiles(actor,visible) values(who,p_visible)
     on conflict(actor) do update set visible=excluded.visible;
 elsif p_op='unlink' then
   delete from concert.fan_lights where light_id=p_light and actor=who;
 else
   if p_token is null or length(p_token) not between 16 and 128 then raise exception 'INVALID_INPUT'; end if;
   -- Same SHA-256 representation as the legacy edit/remove functions; builtin avoids extension search-path assumptions.
   perform 1 from public.lights where id=p_light and token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex')
     and status in ('published','pending') for share;
   if not found then raise exception 'LIGHT_PROOF_REQUIRED'; end if;
   if (select count(*) from concert.fan_lights where actor=who)>=20 and not exists(select 1 from concert.fan_lights where light_id=p_light and actor=who) then raise exception 'RATE_LIMITED'; end if;
   insert into concert.fan_lights(light_id,actor) values(p_light,who) on conflict(light_id) do nothing;
   select actor into current_actor from concert.fan_lights where light_id=p_light;
   if current_actor is distinct from who then raise exception 'LIGHT_ALREADY_LINKED'; end if;
 end if;
 return true;
end $$;

-- Public projection only. Never return auth UUID, email, light token, device hash, future plans or private memories.
create function public.concert_light_profile(p_light text) returns uuid language plpgsql volatile security definer set search_path='' as $$
declare result uuid;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 if p_light is null or p_light !~ '^[a-z0-9]{6,16}$' then return null; end if;
 if not coalesce((select enabled from concert.identity_settings where singleton),false) then return null; end if;
 perform concert.take_read_budget('fan-light',120);
 select f.public_id into result from concert.fan_lights fl join concert.fan_profiles f on f.actor=fl.actor and f.visible
 join concert.profiles p on p.id=f.actor and p.approved join public.lights l on l.id=fl.light_id and l.status='published'
 where fl.light_id=p_light;
 return result;
end $$;
create function public.concert_fan_profile(p_profile uuid,p_page int default 0) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid; display_name text; result jsonb;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 if p_profile is null or p_page is null or p_page not between 0 and 10000 then raise exception 'INVALID_INPUT'; end if;
 if not coalesce((select enabled from concert.identity_settings where singleton),false) then return null; end if;
 perform concert.take_read_budget('fan-profile',90);
 select f.actor,p.name into who,display_name from concert.fan_profiles f join concert.profiles p on p.id=f.actor and p.approved
 where f.public_id=p_profile and f.visible;
 if who is null then return null; end if;
 with shared as materialized (
   select s from concert.attendance a join concert.shows s on s.id=a.show_id
   where a.actor=who and a.visible and a.intent='attended' and concert.eligible(s)='attended'
 ), page as (select s from shared order by (s).local_date desc,(s).local_time desc nulls last,(s).public_id limit 25 offset p_page*25)
 select jsonb_build_object('name',display_name,'total',(select count(*) from shared),
  'countries',(select count(distinct (s).country) from shared), 'tours',(select count(distinct (s).tour) from shared),
  'favorite',(select concert.project(sh.s) from shared sh join concert.favorites f on f.actor=who and f.show_id=(sh.s).id),
  'items',coalesce((select jsonb_agg(concert.project(s) order by (s).local_date desc,(s).local_time desc nulls last,(s).public_id) from page),'[]'::jsonb),
  'lights',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name) order by fl.linked_at desc)
   from concert.fan_lights fl join public.lights l on l.id=fl.light_id and l.status='published' where fl.actor=who),'[]'::jsonb)) into result;
 return result;
end $$;
revoke all on function public.concert_identity_ready(),public.concert_identity_status(),public.concert_identity_change(text,text,text,boolean),public.concert_light_profile(text),public.concert_fan_profile(uuid,int) from public,anon,authenticated,service_role;
grant execute on function public.concert_identity_ready(),public.concert_light_profile(text),public.concert_fan_profile(uuid,int) to anon,authenticated;
grant execute on function public.concert_identity_status(),public.concert_identity_change(text,text,text,boolean) to authenticated;
commit;
