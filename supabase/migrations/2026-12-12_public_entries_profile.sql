-- Show pages: lets the "Fans who were there" and "Memories" lists link a name to that fan's public profile.
-- The id is returned ONLY when the fan chose a public profile (fan_profiles.visible), the display name is approved,
-- and the identity switch is on. Otherwise the item is exactly what it was before. Same signature, same grants.
-- Does not touch tables, RLS or either switch. Run it yourself in the SQL Editor; rollback in supabase/rollback/.
create or replace function public.concert_public(p_id text,p_kind text,p_after uuid default null,p_limit int default 20)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare result jsonb; linked boolean;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 if p_kind is null or p_kind not in ('names','memories') or p_limit is null or p_limit not between 1 and 50 then raise exception 'INVALID_INPUT'; end if;
 perform concert.take_read_budget('public-list',600);
 linked:=coalesce((select enabled from concert.identity_settings where singleton),false);
 with eligible as not materialized (
 select a.entry, jsonb_build_object('entry',a.entry,'name',p.name)||case when linked and fp.visible then jsonb_build_object('profile',fp.public_id) else '{}'::jsonb end item
 from concert.shows s join concert.attendance a on a.show_id=s.id and a.intent=concert.eligible(s)
 join concert.profiles p on p.id=a.actor and p.approved
 left join concert.fan_profiles fp on fp.actor=a.actor
 where s.public_id=p_id and a.visible and p_kind='names'
 union all
 select m.entry,jsonb_build_object('entry',m.entry,'name',p.name,'body',m.body,'approvedAt',m.approved_at)||case when linked and fp.visible then jsonb_build_object('profile',fp.public_id) else '{}'::jsonb end
 from concert.shows s join concert.memories m on m.show_id=s.id and m.status='approved'
 join concert.attendance a on (a.actor,a.show_id)=(m.actor,m.show_id) and a.intent='attended'
 join concert.profiles p on p.id=m.actor and p.approved
 left join concert.fan_profiles fp on fp.actor=m.actor
 where s.public_id=p_id and concert.eligible(s)='attended' and p_kind='memories'
 ), page as (select * from eligible where p_after is null or entry>p_after order by entry limit p_limit+1),
 items as (select * from page order by entry limit p_limit)
 select jsonb_build_object('count',(select count(*) from eligible),'items',coalesce(jsonb_agg(item order by entry),'[]'),
 'next',case when (select count(*) from page)>p_limit then (select entry from items order by entry desc limit 1) end)
 into result from items; return result;
end $$;
