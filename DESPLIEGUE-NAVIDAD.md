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

---

# Fase 3: Santa's North Pole HQ + BSB Ticket Department

Solo el **25 de diciembre** (hora local del visitante), escondido en el hielo del Ártico (`XMAS.northPole` en
`src/config.ts`: cerca del Polo Norte, visible desde zoom 4.2). No aparece en menús, búsqueda ni en el pop-up.
Al tocarlo se abre el HQ con tres departamentos:

- **BSB Ticket Department**: la oficina con el elfo agobiado (mira la pantalla, coge el teléfono, suspira),
  los indicadores de broma (99 % · Not enough. · Larger Than Life.), y los avisos que rotan de uno en uno.
  No hay cola, compra ni registro de ningún tipo.
- **Backstreet Mailroom**: el mismo formulario que el botón Christmas Mail.
- **Christmas Mailbag**: lleva a /christmas/2026 (el lector llega en la siguiente entrega).

Archivos: `src/components/NorthPole.tsx` (capa del mapa, dibujada en canvas como Santa y el piano),
`src/panels/NorthPolePanel.tsx`, y pequeños cambios en `App.tsx`, `AppContext.ts`, `panels/index.tsx`,
`config.ts`, `styles.css`. Sin base de datos ni peticiones de red.

Probarlo antes del 25 (solo en Preview de Vercel con `VITE_XMAS_PREVIEW=on`):
- `?xmas=2026-12-25&hq=open` abre el HQ directamente.
- `?xmas=2026-12-25&hq=here` pone el pueblecito donde estés mirando (haz zoom > 4.2).
En producción esos parámetros no hacen nada. Para quitarlo: `VITE_XMAS_FX=off` y redeploy.

## Fase 3b · Lector del Mailbag (25 dic)

Solo frontend: no hay SQL nuevo ni Edge Function nueva (usa `christmas_stats`, `christmas_wishes_page`, `christmas_wish`, `report_christmas_wish`, ya aplicadas).
- `/christmas/2026` el día 25 (fecha local del visitante) muestra el lector: contador, filtro por país, "Surprise me", cartas, Compartir, Reportar y enlace `?w=<id>` a una carta concreta. Pasado el 25 sigue como archivo.
- Antes del 25 no hay ninguna carta ni en el HTML ni en la red: las funciones devuelven `{sealed:true}` con el reloj del servidor.
- Interruptor: `VITE_XMAS=off` o `christmas_events.enabled=false` (nuevos deseos). Para ocultar una carta: `status='hidden'` en `christmas_wishes`.
- Las cartas de ejemplo ("Sample · …") solo salen en builds con `VITE_XMAS_PREVIEW=on` o sin Supabase; nunca en producción.

## Fase 3c · Toques del 25 de diciembre

Todo se muestra solo el día 25 local del visitante (y se apaga con `VITE_XMAS_FX=off`). Sin SQL salvo el lightstick.
- **Tarjeta de bienvenida** (una vez por dispositivo, a los 3,5 s, no bloquea el mapa): enlace al Mailbag y "Light up the world", que lanza la ola de luz que ya existe.
- **Nieve** ligera (34 copos en móvil, 70 en escritorio), pausada con la pestaña oculta y desactivada con `prefers-reduced-motion`.
- **Piano de Kevin** con guirnalda y lazo; **Santa** cuenta un chiste distinto en cada toque.
- **Lightstick navideño** (migración `2026-12-11_christmas_lightstick.sql`, aditiva, con rollback): casilla "Wrap my lightstick for Christmas" en el formulario; lazo, cinta y nieve en el lightstick del formulario, de la ceremonia y del panel de la luz. No cambia el color, el punto del mapa, los contadores ni `light_stick`.
  - Tabla nueva `light_designs` (RLS sin políticas) y dos funciones: `set_light_design` (exige la clave privada, como `remove_light`, y solo funciona mientras sea 25 de diciembre en algún lugar del mundo según el reloj del servidor) y `light_designs_by_id`.
  - Orden: aplicar la migración (SQL Editor) y luego desplegar el frontend. Si la migración no está aplicada, el lightstick sigue funcionando: el envoltorio solo se ve en ese dispositivo.

- **Tarjetas personalizadas** (Mailbag): botón "Save as card" en cada carta; genera en el navegador una imagen 1080x1350 con el mensaje, nombre, ciudad y país, y la comparte (Web Share) o la descarga. No se sube nada.

## Aviso de Novedades (What's new)
- Antes del 25: "A Very Backstreet Christmas is now live" (buzón abierto, mensajes sellados).
- Desde el 25 hasta el 6 de enero: "The Backstreet Christmas Mailbag is open!" con enlace a /christmas/2026. El punto de "nuevo" reaparece una vez (id `…-open`).
- Desde el 26: texto de archivo. Después del 6 de enero el aviso desaparece.
- Probado en preview con ?xmas=2026-12-24 / 25 / 26 y 2027-01-10 (solo con VITE_XMAS_PREVIEW=on, nunca en Production).

## Probar la casa del Polo Norte (solo Preview)
- `/?hq=pole` vuela a la casa (también en producción mientras haya nieve; en Preview, `/?xmas=2026-12-25&hq=pole`), en la isla pequeña de Groenlandia junto a Station Nord (81,65° N, 17,73° O, zoom 5).
- `/?xmas=2026-12-25&hq=here` pone la casa donde estés mirando; `&hq=open` abre su panel.
- Verificado en MapLibre con estilo en blanco (escritorio y móvil): la casa se dibuja en esa isla de Groenlandia desde zoom 4. Sin zoom suficiente no sale, es a propósito.

## Nieve y casa del Polo Norte desde el 5 de diciembre
- Fase nueva `snowy`: nieve y casa del Polo Norte desde que abre el buzón (5 dic) hasta el 6 de enero. Se apaga con `VITE_XMAS_FX=off`.
- Siguen solo el 25: tarjeta de bienvenida, guirnalda del piano, bromas de Santa y el envoltorio de la lightstick.
- El Mailbag sigue sellado hasta el 25 (lo comprueba la base de datos, no el navegador).
- Probado en MapLibre con estilo en blanco: 4 dic nada; 10 dic nieve y casa (sin tarjeta de bienvenida); 25 dic todo; 7 ene nada.

## Toques navideños desde el 5 de diciembre
Tarjeta de bienvenida (antes del 25: "escribe tu deseo"; el 25 vuelve a salir con "abre el Mailbag"), chistes de Santa, guirnalda del piano y lightstick envuelto
están activos del 5 de diciembre al 6 de enero. Lo único que sigue cerrado hasta el 25 es la lectura del Mailbag (lo decide la base de datos).
La migración `2026-12-11_christmas_lightstick.sql` ahora acepta envolver desde la apertura del Mailroom. Si ya la aplicaste antes, vuelve a ejecutar solo el bloque `create or replace function public.set_light_design`.
