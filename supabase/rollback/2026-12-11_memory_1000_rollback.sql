-- Rollback of 2026-12-11_memory_1000.sql. Fails if a memory longer than 500 characters exists: shorten or delete it first.
-- Changes the memory text check and the validation inside public.concert_change. No data, grants or gates change.
begin;
set local lock_timeout = '5s';
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'concert.memories'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%length(body)%';
  if c is null then raise exception 'memory length constraint not found'; end if;
  execute format('alter table concert.memories drop constraint %I', c);
  alter table concert.memories add constraint memories_body_check
    check (length(body) between 1 and 500 and body !~ '[[:cntrl:]]');
end $$;

create or replace function public.concert_change(p_op text,p_id text default null,p_intent text default null,p_visible boolean default null,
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

commit;
