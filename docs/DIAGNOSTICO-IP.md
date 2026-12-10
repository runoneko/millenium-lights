# Diagnóstico de IP y sal HMAC (auditoría, puntos 1 y 2)

Nada de esto toca luces, cartas ni reportes. Todo se hace primero en **Experimental**.

## Parte A: averiguar qué valor de IP es de fiar

### 0. Tu IP pública
Abre https://api.ipify.org en el mismo ordenador. Esa es `MI_IP`.
`PRUEBA` será una IP de documentación que nadie tiene: `203.0.113.7`.

### 1. Supabase (PostgREST): lo que usan `report_light`, `report_christmas_wish` y los límites de I Was There
1. SQL Editor → ejecuta `supabase/diagnostics/2026-12-10_ip_diag_create.sql`.
2. Desde tu terminal (la anon key es la pública de la web, no es un secreto):

```bash
URL=https://TU-PROYECTO.supabase.co
KEY=TU_ANON_KEY
MI_IP=x.x.x.x

# a) llamada normal
curl -s "$URL/rest/v1/rpc/ml_diag_ip" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -d "{\"p_mine\":\"$MI_IP\",\"p_probe\":\"203.0.113.7\"}"

# b) la misma, inyectando una IP falsa como haría un atacante
curl -s "$URL/rest/v1/rpc/ml_diag_ip" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -H "X-Forwarded-For: 203.0.113.7" \
  -H "X-Real-IP: 203.0.113.7" -H "CF-Connecting-IP: 203.0.113.7" \
  -d "{\"p_mine\":\"$MI_IP\",\"p_probe\":\"203.0.113.7\"}"
```

### 2. Edge Functions: lo que usan `light`, `wish` y `contact`
```bash
supabase functions deploy diag-ip --no-verify-jwt
curl -s "$URL/functions/v1/diag-ip?mine=$MI_IP&probe=203.0.113.7"
curl -s "$URL/functions/v1/diag-ip?mine=$MI_IP&probe=203.0.113.7" -H "X-Forwarded-For: 203.0.113.7" -H "CF-Connecting-IP: 203.0.113.7"
supabase functions delete diag-ip
```

### 3. Vercel: lo que ve Vercel y lo que ve Supabase cuando llama Vercel (como `/api/concert-show`)
En el entorno **Preview** de Experimental añade la variable `DIAG_IP=on` y despliega:
```bash
curl -s "https://TU-PREVIEW.vercel.app/api/diag-ip?mine=$MI_IP&probe=203.0.113.7"
curl -s "https://TU-PREVIEW.vercel.app/api/diag-ip?mine=$MI_IP&probe=203.0.113.7" -H "X-Forwarded-For: 203.0.113.7"
```
Después quita `DIAG_IP` y borra `api/diag-ip.js`.

### 4. Limpieza, obligatoria
SQL Editor → `supabase/diagnostics/2026-12-10_ip_diag_drop.sql`, y borra la función `diag-ip` y `api/diag-ip.js`.

### Cómo leer el resultado
Cada respuesta enseña las IPs **enmascaradas** (`85.253.x.x`) y dos marcas por posición:
`is_mine` (es tu IP real) e `is_probe` (es la falsa que inyectaste). Las cabeceras sensibles nunca
se devuelven; de ellas solo se ven los nombres.

La fuente buena es **la posición que tiene `is_mine: true` en las dos llamadas (a y b) y nunca `is_probe: true`**.

| Lo que ves en la llamada b | Significa | Valor de la fuente |
|---|---|---|
| pos 1 es la falsa y tu IP aparece después | el primer valor lo controla el visitante | `xff:-N`, contando desde el final hasta tu IP (p. ej. `xff:-2`) |
| pos 1 sigue siendo tu IP | el proxy sustituye la cabecera | `xff:1` |
| la última posición no es tu IP (es de Supabase o Vercel) | «el último valor» comparte cubo entre todos | no usar `xff:-1` |
| `cf-connecting-ip` es tu IP en a y en b | Cloudflare la fija y no se puede falsificar | `header:cf-connecting-ip` |

Mándame las cuatro respuestas (ya van enmascaradas) y te digo el valor exacto.

## Resultado del diagnóstico RPC (10-12-2026)
- `x-forwarded-for` posición 1: **la falsifica el visitante** → no se usa nunca.
- `cf-connecting-ip`: la pone Cloudflare; si se manipula, la petición se rechaza (error 1000) → **fuente de confianza**.
- Con XFF manipulado, la IP real queda en la **última** posición de XFF, igual que `cf-connecting-ip`.

Regla aplicada en la base de datos: `cf-connecting-ip` debe ser una IPv4/IPv6 válida y, si hay XFF, coincidir
con su último valor. Si no, **no hay IP de confianza**: los reportes se ignoran y las lecturas anónimas de
I Was There se rechazan (`CLIENT_IP_REQUIRED`). No hay vuelta a `xff:1` ni un cubo común «unknown».

## Resultado del diagnóstico de Edge Functions (10-12-2026)
- Normal: XFF = IP real, IP real, proxy (13.248.x.x). `cf-connecting-ip` = IP real.
- XFF manipulado: llega idéntico (la pasarela descarta el valor falso).
- `cf-connecting-ip` manipulado: Cloudflare lo rechaza (error 1000).

**Regla Edge, distinta de la de la base de datos:** `cf-connecting-ip` válida y presente en XFF cuando XFF existe.
Exigir que fuese el **último** valor (la regla de la base de datos) rechazaría todas las peticiones legítimas,
porque aquí el último es el proxy. Se activa con el secret `IP_SOURCE=cloudflare`.

Pendiente: diagnóstico de **Vercel** (apartado 3).

## Parte B: aplicar HMAC con Vault (primero en Experimental)

1. **Clave, una sola vez, en el SQL Editor.** La genera la propia base de datos y no queda en ningún archivo:
   ```sql
   select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'ml_ip_hmac_key',
                              'HMAC key for anonymous connection hashes (reports, rate limits)');
   ```
2. Ejecutar `supabase/migrations/2026-12-10_client_ip_hmac.sql`. Va en una transacción: si falta la clave, no aplica nada.
3. **Edge Functions**: secret `IP_SOURCE=cloudflare` y volver a desplegar `light`, `wish` y `contact`. Mientras `IP_SOURCE` no exista,
   siguen como hasta ahora.
4. Tests de regresión (base de datos local desechable, nunca producción): `npm run test:security`.

Rollback: `supabase/rollback/2026-12-10_client_ip_hmac_rollback.sql`, y borrar el secret `IP_SOURCE`.

**Llamadas desde Vercel:** Supabase recibe ahí la IP del servidor de Vercel, no la del visitante. Hoy ninguna
llamada de servidor usa reportes ni límites (`/api/concert-show` llama a `concert_show`, que no tiene ninguno).
Si en el futuro una llamada de servidor necesita limitar por visitante, tendrá que pasar la IP explícitamente
desde un backend de confianza; no se debe leer de las cabeceras.

### Consecuencias sobre los datos existentes (léelo antes de aplicar)
Consulta de solo lectura para ver el tamaño:
```sql
select (select count(*) from reports) light_reports,
       (select count(*) from christmas_wish_reports) wish_reports,
       (select count(*) from lights where reports > 0) lights_with_reports,
       (select count(*) from lights where reports >= 5 and status = 'pending') lights_hidden_by_reports;
```
- **Contadores:** `lights.reports` y `christmas_wishes.reports` **no cambian**. Ninguna luz ni carta cambia de estado.
- **Reportes antiguos:** dejan de coincidir con los nuevos hashes (`h2:`). Quien ya reportó una luz puede reportarla
  **una vez más**. Es el único efecto.
- **Lo que no se toca:** `banned`, el límite de una luz por dispositivo y el de 3 al día por conexión. Usan los hashes de
  las Edge Functions (`CONTACT_SALT`), que no cambian. Lo único que cambia ahí es de qué cabecera se lee la IP.
- **Privacidad:** los hashes antiguos de `reports` y `christmas_wish_reports` se hicieron con la sal pública y se pueden
  revertir. Opcional, decidid vosotros; anonimizarlos solo quita la deduplicación de esos reportes antiguos:
  ```sql
  update reports set ip_hash = 'legacy' where ip_hash not like 'h2:%';
  update christmas_wish_reports set ip_hash = 'legacy:' || md5(random()::text)
   where ip_hash not like 'h2:%';
  ```
