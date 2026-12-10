-- TEMPORARY · IP diagnostics (read-only). Run in the SQL Editor, test, then run ip_diag_drop.sql.
-- Touches no table: it only reads the request headers of the call itself.
-- It never returns a full address: each value is masked (IPv4 → 1.2.x.x, IPv6 → first two blocks) and
-- only compared with the values YOU send (p_mine = your public IP, p_probe = the fake one you inject).
create or replace function public.ml_diag_mask(v text) returns text
language sql immutable set search_path = '' as $$
  select case
    when v is null then null
    when v ~ '^\d{1,3}(\.\d{1,3}){3}$' then split_part(v,'.',1)||'.'||split_part(v,'.',2)||'.x.x'
    when v like '%:%' then split_part(v,':',1)||':'||split_part(v,':',2)||':…'
    else '(not an IP, '||length(v)||' chars)' end
$$;

create or replace function public.ml_diag_ip(p_mine text default null, p_probe text default null) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  xff text := h->>'x-forwarded-for';
  one jsonb := '{}'::jsonb;
  k text;
begin
  foreach k in array array['x-real-ip','cf-connecting-ip','x-envoy-external-address','true-client-ip','x-client-ip'] loop
    if h->>k is not null then
      one := one || jsonb_build_object(k, jsonb_build_object('masked', public.ml_diag_mask(btrim(h->>k)),
               'is_mine', btrim(h->>k) = p_mine, 'is_probe', btrim(h->>k) = p_probe));
    end if;
  end loop;
  return json_build_object(
    'xff_parts', coalesce((select json_agg(json_build_object('pos', o, 'masked', public.ml_diag_mask(btrim(p)),
                      'is_mine', btrim(p) = p_mine, 'is_probe', btrim(p) = p_probe) order by o)
                    from unnest(string_to_array(xff, ',')) with ordinality t(p, o)), '[]'::json),
    'other_headers', one,
    'header_names', (select json_agg(key order by key) from json_object_keys(h) key));   -- names only, never values
end $$;

revoke all on function public.ml_diag_mask(text), public.ml_diag_ip(text, text) from public;
grant execute on function public.ml_diag_ip(text, text) to anon;
