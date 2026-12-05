# A Very Backstreet Christmas — Fase 1–2: Santa's Backstreet Mailroom

Esta entrega abre el **Mailroom** (enviar deseos de Navidad) y la página **bsbarmy.com/christmas/2026** con el
Mailbag **sellado**. El lector del Mailbag (25 dic), North Pole HQ, Ticket Department, piano navideño, lightstick
de Navidad, tarjetas, nieve y olas navideñas llegan en las siguientes entregas.

## Qué incluye

| Pieza | Dónde |
|---|---|
| Tablas + funciones (aditivo, no toca `lights`) | `supabase/migrations/2026-12-06_christmas_mailroom.sql` (también al final de `supabase/supabase.sql`) |
| Rollback | `supabase/rollback/2026-12-06_christmas_mailroom_rollback.sql` |
| Edge Function nueva `wish` | `supabase/functions/wish/index.ts` (mismos secretos que `light`) |
| Botón **Christmas Mail** (arriba a la izquierda, 5–25 dic en la hora local del visitante) | `src/App.tsx`, `src/panels/MailPanel.tsx` |
| Mailroom: postal, animación, confirmación | `src/components/Mailroom.tsx` |
| Página `/christmas/2026` (sin mapa, ~80 KB gzip) | `christmas.html`, `src/christmas.tsx`, `src/components/ChristmasPage.tsx` |
| Fechas e interruptores | `XMAS` en `src/config.ts`, `src/lib/christmas.ts` |
| Imagen para redes | `public/og-christmas-2026.jpg` (estática, sin `/api/og`) |
| Privacidad (frase añadida) | `src/components/AboutContent.tsx` |
| Sitemap, redirecciones `/christmas` → `/christmas/2026` | `public/sitemap.xml`, `vercel.json` |

## Orden de despliegue (tú decides cuándo)

1. **Supabase → SQL Editor**: pega y ejecuta `supabase/migrations/2026-12-06_christmas_mailroom.sql`.
   Es aditivo: crea 4 tablas nuevas y funciones nuevas. No modifica ninguna tabla existente.
2. **Edge Function**: `supabase functions deploy wish --no-verify-jwt`
   (o en el panel: Edge Functions → Deploy new function → nombre `wish` → pega el código; desactiva "Verify JWT").
   No hay secretos nuevos: usa `ALLOWED_ORIGINS`, `CONTACT_SALT` y `TURNSTILE_SECRET` que ya tiene `light`.
3. **Vercel**: sube el zip y despliega. El botón Christmas Mail aparece solo (ya es 5 dic o más en todo el mundo).
4. Prueba: abre bsbarmy.com → Christmas Mail → escribe un deseo de prueba → debe salir "Special delivery accepted!".
   Luego en Supabase → Table Editor → `christmas_wishes` verás la fila. Ponle `status = hidden` para que no se publique.

Si el paso 1–2 no está hecho y alguien envía un deseo, verá "The elves dropped the mail…" y **su borrador no se pierde**.

## Moderación (desde ya)

Table Editor → `christmas_wishes`:
- `approved`: se publicará **el 25** (aprobar antes no lo hace público: todas las funciones de lectura comprueban la fecha con el reloj de la base de datos).
- `pending`: espera revisión. Entran así los que tienen enlaces, emails, teléfonos o palabras marcadas (el mismo filtro que las luces), y los que reciben 3 reportes.
- `hidden`: rechazado / retirado. Si alguien pide borrar su deseo (por Contact), ponlo en `hidden`.
- Para que **todo** espere revisión: en la función `submit_christmas_wish`, cambia `'approved'` por `'pending'` (comentario en el SQL).

## Reglas

- Un deseo por navegador y Navidad (id anónimo del navegador, con hash en el servidor). No hay límite estricto por IP: hasta 10 al día por conexión (familias, grupos).
- Pulsar dos veces = una sola carta. Mensaje idéntico a otro de este año = "duplicate".
- Ventana: del 5 al 25 de diciembre **en la zona horaria del visitante**, comprobado en el servidor. Una zona inventada cuenta como UTC−12 (nunca abre antes).
- Los deseos **no son luces**: no ocupan sitio en el mapa, no cuentan en totales, países, ciudades ni hitos.
- Los datos privados (hashes) están en `christmas_wish_meta`, inaccesible al público.

## Interruptores

- Cerrar envíos sin desplegar: `update christmas_events set enabled = false where year = 2026;`
- Vercel → `VITE_XMAS_MAILROOM=off` (oculta botón y formulario) o `VITE_XMAS=off` (todo el evento) → redeploy.
- Preview protegido: `VITE_XMAS_PREVIEW=on` **solo en el entorno Preview de Vercel**. Ahí `?xmas=2026-12-25` simula fechas y los deseos no se envían a ninguna parte. En producción ese parámetro no hace nada.

## Probado

- SQL en un Postgres 16 local con el esquema completo: envío, doble pulsación, duplicado, filtro → pending,
  zona horaria inválida, país inválido, año sin evento, árabe/RTL y emojis, permisos (`anon` no puede enviar
  ni leer tablas), Mailbag sellado antes del 25, apertura, filtro por país, contadores, ocultar/reportar,
  y que `lights` no cambia.
- Build completo (`vite build` + prerender) y la página `/christmas/2026` y el panel del mapa en Chromium
  (escritorio y móvil, Tallinn y Honolulu), con el envío en modo demo (sin Supabase).
- **No probado**: la Edge Function `wish` contra tu Supabase real (no tengo acceso). Haz la prueba del paso 4.
