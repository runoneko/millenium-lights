#!/usr/bin/env python3
"""
Founding Sparks: attribution candidates from the Umami Cloud export.

Reads the Umami export (CSV, .csv.gz or .zip; one or several files), finds visits that
LANDED on /light/<id> from outside the site and lit a lightstick in that same visit,
and writes:

  out/candidates.csv        every candidate, with the reason it was kept or dropped
  out/validate_detail.sql   read-only query for Supabase: verdict per candidate
  out/validate_ranking.sql  read-only query for Supabase: conservative ranking with names

Nothing is written to the database: the SQL files contain only SELECT statements.

Usage:  python3 -I sparks.py <export files or folder> [--out out]
"""
import csv, gzip, io, os, re, sys, zipfile
from collections import defaultdict
from datetime import datetime, timedelta, timezone

LIGHT_PATH = re.compile(r'^/light/([a-z0-9]{6,16})/?$', re.I)
OWN_DOMAIN = 'bsbarmy.com'
MAX_TO_LIGHT = timedelta(minutes=60)     # landing -> lit, same visit
QUIET_BEFORE = timedelta(minutes=60)     # no activity in the same session before the landing
COLLISION = timedelta(minutes=3)         # another lit with same color+country this close = ambiguous

csv.field_size_limit(10**8)


# ---------- reading ----------
def open_texts(paths):
    for p in paths:
        if os.path.isdir(p):
            yield from open_texts(sorted(os.path.join(p, f) for f in os.listdir(p)))
        elif p.endswith('.zip'):
            with zipfile.ZipFile(p) as z:
                for n in z.namelist():
                    if n.endswith('/'): continue
                    raw = z.read(n)
                    if n.endswith('.gz'): raw = gzip.decompress(raw)
                    if n.endswith(('.csv', '.csv.gz', '.txt')):
                        yield n, io.StringIO(raw.decode('utf-8-sig', 'replace'))
        elif p.endswith('.gz'):
            yield p, io.TextIOWrapper(gzip.open(p), encoding='utf-8-sig', errors='replace')
        elif p.endswith('.csv'):
            yield p, open(p, encoding='utf-8-sig', errors='replace', newline='')


def ts(s):
    s = (s or '').strip()
    if not s: return None
    if re.fullmatch(r'\d{12,13}', s): return datetime.fromtimestamp(int(s) / 1000, timezone.utc)
    s = s.replace('T', ' ').replace('Z', '+00:00')
    for f in ('%Y-%m-%d %H:%M:%S.%f%z', '%Y-%m-%d %H:%M:%S%z', '%Y-%m-%d %H:%M:%S.%f', '%Y-%m-%d %H:%M:%S'):
        try:
            d = datetime.strptime(s, f)
            return d if d.tzinfo else d.replace(tzinfo=timezone.utc)   # Umami stores UTC
        except ValueError:
            pass
    return None


def load(paths):
    """Returns events {event_id: dict} with event data merged in as d_<key>."""
    events, data, files = {}, defaultdict(dict), []
    for name, fh in open_texts(paths):
        r = csv.DictReader(fh)
        cols = [c.strip().lower() for c in (r.fieldnames or [])]
        files.append((name, cols))
        for row in r:
            row = {k.strip().lower(): (v or '').strip() for k, v in row.items() if k}
            eid = row.get('event_id') or row.get('website_event_id') or row.get('id')
            key = row.get('data_key') or row.get('event_key')
            if key and eid:                               # event-data row (separate file or flattened)
                val = row.get('string_value') or row.get('number_value') or row.get('event_value') or ''
                data[eid][key] = val
            if eid and (row.get('url_path') or row.get('event_name') or row.get('event_type')) and row.get('created_at'):
                if eid not in events:
                    events[eid] = {
                        'id': eid,
                        'session': row.get('session_id', ''),
                        'visit': row.get('visit_id', ''),
                        'at': ts(row.get('created_at')),
                        'path': row.get('url_path', ''),
                        'ref': (row.get('referrer_domain') or '').lower(),
                        'type': row.get('event_type', ''),
                        'name': row.get('event_name', ''),
                    }
    for eid, d in data.items():
        if eid in events:
            for k, v in d.items(): events[eid]['d_' + k] = v
    return [e for e in events.values() if e['at']], files


# ---------- attribution ----------
def is_view(e): return e['type'] == '1' or (not e['name'] and e['path'])
def is_lit(e):  return e['name'] == 'lightstick-lit'


def candidates(events):
    by_visit, by_session = defaultdict(list), defaultdict(list)
    for e in events:
        by_visit[e['visit'] or e['session']].append(e)
        by_session[e['session']].append(e)
    for v in by_visit.values(): v.sort(key=lambda e: e['at'])
    for s in by_session.values(): s.sort(key=lambda e: e['at'])

    lits = sorted((e for e in events if is_lit(e)), key=lambda e: e['at'])
    out = []
    for vid, evs in by_visit.items():
        first = evs[0]
        if not is_view(first): continue                   # activity before the first page: skip silently
        m = LIGHT_PATH.match(first['path'])
        if not m: continue
        ref = m.group(1).lower()
        lit_after = [e for e in evs if is_lit(e)]
        if not lit_after: continue                        # landed, didn't light: not a candidate
        c = {'ref': ref, 'visit': vid, 'session': first['session'], 'landed_at': first['at'],
             'referrer': first['ref'], 'lit_at': lit_after[0]['at'],
             'color': (lit_after[0].get('d_color') or '').lower(),
             'country': (lit_after[0].get('d_country') or '').upper(), 'drop': ''}
        earlier = [e for e in by_session[first['session']]
                   if first['at'] - QUIET_BEFORE <= e['at'] < first['at']]
        if OWN_DOMAIN in first['ref']:                     c['drop'] = 'entrada interna (referrer bsbarmy.com)'
        elif earlier:                                      c['drop'] = 'actividad previa en la sesión (<60 min)'
        elif any(is_lit(e) and e['at'] < first['at'] for e in by_session[first['session']]):
                                                           c['drop'] = 'la sesión ya había encendido antes'
        elif len(lit_after) > 1:                           c['drop'] = 'varios encendidos en la visita'
        elif c['lit_at'] - c['landed_at'] > MAX_TO_LIGHT:  c['drop'] = 'más de 60 min hasta encender'
        elif c['color'] not in ('blue', 'white') or not re.fullmatch(r'[A-Z]{2}', c['country']):
                                                           c['drop'] = 'evento sin color/país'
        out.append(c)

    # another lightstick-lit (anywhere) with the same color+country within ±3 min → can't tell them apart
    for c in out:
        if c['drop']: continue
        twins = [e for e in lits
                 if abs(e['at'] - c['lit_at']) <= COLLISION and e.get('d_color', '').lower() == c['color']
                 and e.get('d_country', '').upper() == c['country']]
        if len(twins) > 1: c['drop'] = 'otro encendido igual (color+país) en ±3 min'
    return out


# ---------- SQL ----------
def q(s): return "'" + str(s).replace("'", "''") + "'"


def values(cs):
    rows = [f"({q(c['ref'])},{q(c['visit'])},{q(c['landed_at'].isoformat())}::timestamptz,"
            f"{q(c['lit_at'].isoformat())}::timestamptz,{q(c['color'])},{q(c['country'])})" for c in cs]
    return 'c(ref, visit, landed_at, lit_at, color, country) as (values\n  ' + ',\n  '.join(rows) + '\n)'


CORE = """
-- READ-ONLY: only SELECTs. Nothing is written.
with {values},
m as (   -- the new light: same color + country, created 90 s before → 15 s after the Umami event
  select c.*, l.id as new_id, l.status as new_status, l.device_hash as new_dev, l.ip_hash as new_ip,
         extract(epoch from (c.lit_at - l.created_at))::int as skew_s
  from c left join lights l
    on l.color = c.color and l.country = c.country
   and l.created_at between c.lit_at - interval '90 seconds' and c.lit_at + interval '15 seconds'
),
per_visit as (select visit, count(new_id) as n from m group by visit),
per_light as (select new_id, count(*) as n from m where new_id is not null group by new_id),
v as (
  select m.*, r.name as ref_name, r.city as ref_city, r.country as ref_country, r.status as ref_status,
    case
      when pv.n = 0                     then 'sin luz en Supabase (borrada o desfase)'
      when pv.n > 1                     then 'ambigua: varias luces posibles'
      when pl.n > 1                     then 'ambigua: luz reclamada por dos visitas'
      when r.id is null                 then 'la luz origen ya no existe'
      when r.status <> 'published'      then 'luz origen moderada/oculta'
      when coalesce(r.published_at, r.created_at) > m.landed_at then 'luz origen aún no publicada al aterrizar'
      when m.new_id = r.id              then 'autorreferencia (misma luz)'
      when m.new_status <> 'published'  then 'luz nueva no publicada'
      when m.new_dev = r.device_hash    then 'autorreferencia (mismo dispositivo)'
      when m.new_ip = r.ip_hash         then 'misma red que la autora'
      else 'ok'
    end as verdict
  from m
  join per_visit pv using (visit)
  left join per_light pl on pl.new_id = m.new_id
  left join lights r on r.id = m.ref
),
capped as (   -- at most 5 inspired lights per sharer from the same network
  select v.*, row_number() over (partition by ref, new_ip order by lit_at) as k from v where verdict = 'ok'
)
"""

DETAIL = CORE + """
select ref, ref_name, verdict, new_id, skew_s, color, country, landed_at, lit_at, visit
from v order by verdict <> 'ok', ref, lit_at;
"""

RANKING = CORE + """
select r.ref as light_id, l.name, l.city, l.country, l.created_at::date as lit_on,
       count(distinct r.new_dev) filter (where r.k <= 5) as verified_sparks,   -- distinct devices
       count(*) filter (where r.k <= 5)              as attributions,         -- = verified_sparks unless a device repeats
       count(*) filter (where r.k > 5)               as over_ip_cap,
       (select count(*) from v where v.ref = r.ref and v.verdict = 'misma red que la autora') as same_network,
       (select count(*) from v where v.ref = r.ref and v.verdict like 'ambigua%%') as ambiguous
from capped r join lights l on l.id = r.ref
group by r.ref, l.name, l.city, l.country, l.created_at
order by verified_sparks desc, l.created_at;   -- full list (export it as CSV from the results)
"""


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out_dir = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else 'out'
    if '--out' in sys.argv: args.remove(out_dir)
    if not args: sys.exit(__doc__)
    events, files = load(args)
    for n, cols in files: print(f'· {n}: {", ".join(cols[:14])}{" …" if len(cols) > 14 else ""}')
    lits = sum(is_lit(e) for e in events)
    with_data = sum(bool(is_lit(e) and e.get('d_color') and e.get('d_country')) for e in events)
    print(f'eventos: {len(events):,} · lightstick-lit: {lits:,} (con color+país: {with_data:,})')
    if not lits: sys.exit('No encuentro eventos lightstick-lit: revisa las columnas de arriba.')

    cs = candidates(events)
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, 'candidates.csv'), 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['ref', 'visit', 'session', 'landed_at', 'lit_at', 'color', 'country', 'referrer', 'dropped_because'])
        for c in sorted(cs, key=lambda c: (c['ref'], c['lit_at'])):
            w.writerow([c['ref'], c['visit'], c['session'], c['landed_at'].isoformat(), c['lit_at'].isoformat(),
                        c['color'], c['country'], c['referrer'], c['drop']])
    keep = [c for c in cs if not c['drop']]
    drops = defaultdict(int)
    for c in cs:
        if c['drop']: drops[c['drop']] += 1
    print(f'visitas que aterrizan en /light/X y encienden: {len(cs):,} → pasan el filtro Umami: {len(keep):,}')
    for k, n in sorted(drops.items(), key=lambda x: -x[1]): print(f'   descartadas: {n:>5}  {k}')
    top = defaultdict(int)
    for c in keep: top[c['ref']] += 1
    print('top provisional (antes de Supabase):', ', '.join(f'{r} {n}' for r, n in sorted(top.items(), key=lambda x: -x[1])[:10]))

    if keep:
        vals = values(keep)
        for name, body in (('validate_detail.sql', DETAIL), ('validate_ranking.sql', RANKING)):
            with open(os.path.join(out_dir, name), 'w') as f: f.write(body.format(values=vals).replace('%%', '%'))
    print(f'→ {out_dir}/candidates.csv, validate_detail.sql, validate_ranking.sql')


if __name__ == '__main__':
    main()
