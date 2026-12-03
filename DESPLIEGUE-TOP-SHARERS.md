# Top Sharers y contador "Because of you": despliegue y rollback

Fecha: 3 de diciembre de 2026. Afecta a los bloques 1–4. Founding Sparks (bloque 5) va aparte y todavía no toca la base de datos.

## Qué se añade

| Bloque | Archivos | Qué hace |
|---|---|---|
| 1. Base de datos y seguridad | `supabase/migrations/2026-12-03_top_sharers.sql` (y lo mismo al final de `supabase/supabase.sql`) | Añade dos columnas nuevas a `lights`: `ref_id` y `sharer_public`. Crea un índice parcial y cinco funciones: `light_stick_ref`, `_sharer_counts` (la regla de conteo, interna), `my_sparks`, `set_sharer_public` y `top_sharers`. No cambia nada de lo que ya existe. |
| 2. Captura y validación | `src/lib/ref.ts` (nuevo), `src/App.tsx`, `src/panels/FormPanel.tsx`, `src/lib/store.ts`, `supabase/functions/light/index.ts` | Guarda en el dispositivo la luz del primer enlace externo, durante 7 días. Ese dato viaja junto con la luz nueva, y la base de datos lo valida. |
| 3. Contador personal | `src/panels/LightPanel.tsx`, `src/styles.css` | La dueña de una luz ve "Because of you, N more lights are shining…" y un botón para volver a compartir, participe o no en el ranking. También tiene una casilla para participar en Top Sharers. |
| 4. Top Sharers | `src/panels/CountriesPanel.tsx` (`SharersPanel`), `src/panels/index.tsx`, `src/AppContext.ts`, `src/App.tsx`, `src/components/Icons.tsx`, `api/sharers.js` (nuevo), `src/styles.css` | Panel propio, "The fans behind the sparks", que se abre con un botón de personas junto al de Top countries (arriba a la izquierda). Ranking de 10 puestos en caché durante 5 minutos. Top Countries queda exactamente como estaba. |
| Privacidad | `src/components/AboutContent.tsx` | Una frase nueva en el apartado Privacy. |

## Reglas de conteo

Las aplica el servidor y se calculan en cada consulta, así que siempre son coherentes:

- **Cuándo se guarda una referencia.** Cada vez que alguien llega de verdad a `/light/<id>` desde fuera del sitio, también en una pestaña que ya estaba abierta. Una llegada sin referrer (WhatsApp) cuenta; navegar por el mapa nunca cuenta.
- **No se guarda en estos casos:**
  - al recargar la página o al ir atrás/adelante;
  - en un dispositivo que ya encendió su luz;
  - si ya hay una referencia de menos de 7 días (gana la primera).
- **Validación en la base de datos.** La luz de origen tiene que existir y estar publicada antes de que se encienda la nueva. Además, no puede ser la misma luz ni venir del mismo dispositivo.
- **Qué luces cuentan:**
  - solo las publicadas, tanto la de origen como la nueva;
  - una luz borrada, oculta, baneada o pendiente deja de contar en ese mismo momento.
- **Una regla, un sitio.** `my_sparks` y `top_sharers` usan la misma función interna, `_sharer_counts`, así que cuentan exactamente igual.
- **Dispositivos distintos.** Cada dispositivo cuenta una sola vez por luz de origen, aunque dos peticiones suyas se colaran a la vez o vuelva desde otra conexión.
- **Tope por conexión.** Después, como máximo 5 dispositivos por conexión para la misma luz de origen. Dispositivos distintos con el mismo wifi sí cuentan.
- **Ranking público voluntario.** Solo aparecen las dueñas que activan "Take part in Top Sharers". Las demás no salen de ninguna forma, ni siquiera anónimas. El contador privado funciona igual participen o no.
- **Retirada del consentimiento.** `/api/sharers` se cachea en Vercel 5 minutos, sin `stale-while-revalidate` ni caché en el navegador. Al desactivar la casilla, el nombre desaparece en 5 minutos como máximo, y el aviso se lo dice a la fan.
- **Qué no se expone nunca:** hashes, IPs ni el `ref_id` de otras luces.

## Orden de despliegue

Cada paso funciona aunque los siguientes no se hayan desplegado todavía.

1. **SQL (Supabase, SQL Editor).**
   - Pega y ejecuta `supabase/migrations/2026-12-03_top_sharers.sql`.
   - Se puede ejecutar dos veces sin problema.
   - Comprobación: `select top_sharers();` → `[]`.
   - Comprobación: `select count(*) from lights where ref_id is not null;` → `0`.
2. **Edge Function `light`.**
   - Despliega `supabase/functions/light/index.ts` (`supabase functions deploy light` o el editor de Supabase).
   - Si recibe una referencia y `light_stick_ref` no existe, enciende la luz igual que antes, sin referencia.
3. **Vercel.**
   - Sube los archivos web y haz deploy.
   - Las variables `SUPABASE_URL` y `SUPABASE_ANON_KEY` ya existen y no hay que añadir nada.

## Comprobaciones después de desplegar

- [ ] `https://bsbarmy.com/api/sharers` responde `[]` con `cache-control: public, max-age=0, s-maxage=300`. La segunda petición debe dar `x-vercel-cache: HIT`.
- [ ] Encender una luz normal sigue funcionando, sin referencia (prueba de dev). Recuerda que las luces de prueba no deben quedarse en producción.
- [ ] Prueba de referencia:
  1. Abre `https://bsbarmy.com/light/<id>` desde WhatsApp en un móvil que no haya encendido ninguna luz.
  2. En ese navegador, `localStorage.ml_ref` contiene ese id.
  3. Al encender, en Supabase: `select id, ref_id from lights order by created_at desc limit 3;`
- [ ] Como dueña de la luz origen: abre "Find my lightstick" → tu luz. Debe salir "Because of you, 1 more light…" (el contador se guarda 5 minutos en el dispositivo).
- [ ] El botón de personas (arriba a la izquierda) abre el panel Top sharers, y Top countries sigue igual que antes, con All time y Last 24 hours.
- [ ] El panel Top sharers carga. Al activar la casilla, la dueña aparece; al desactivarla, desaparece. En los dos casos tarda 5 minutos como máximo, por la caché.
- [ ] Top countries, compartir el ranking, los milestones, editar y borrar luces funcionan igual que antes.

## Rollback

Cada parte se puede deshacer por separado.

- **Web:** en Vercel, vuelve al deployment anterior con *Instant Rollback*. Las referencias que ya estén guardadas en los navegadores no hacen nada.
- **Edge Function:** vuelve a desplegar la versión anterior. Ignorará el campo `ref`.
- **SQL:** ejecuta a mano `supabase/rollback/2026-12-03_top_sharers_rollback.sql`. Está fuera de `migrations/` a propósito, para que ninguna migración automática lo ejecute.
  - Borra las cinco funciones y el índice.
  - Las columnas se quedan, con las referencias recogidas hasta ese momento. Borrarlas es opcional e irreversible; las líneas están comentadas.
  - Con el SQL deshecho y la web nueva todavía publicada: las luces se encienden igual, el contador no aparece y la pestaña muestra "Top sharers aren't available right now".

## Coste

- **Encender una luz:** el mismo número de llamadas. Con referencia se añade un `UPDATE` de una fila, dentro de la misma transacción.
- **Contador:** una consulta pequeña solo cuando la dueña abre su propia luz, con caché de 5 minutos en su dispositivo. Usa el índice `lights_ref_idx`.
- **Top Sharers:** una consulta cada 5 minutos por región de Vercel. Solo se pide al abrir la pestaña.
- No hay imágenes OG nuevas ni cambios en `/api/og`, `/api/points` ni en la carga del mapa.

## Qué se ha probado y qué no

**Probado:**
- La migración, en un Postgres 16 local con `supabase.sql` completo. Se ejecutó dos veces seguidas.
- Las funciones, contra estos casos:
  - referencia válida;
  - misma red con otro dispositivo;
  - autorreferencia;
  - referencia inexistente;
  - texto malicioso en la referencia;
  - el mismo dispositivo dos veces a la vez y desde otra conexión (cuenta 1);
  - ranking sin nadie apuntado (vacío), solo quien participa, salir y volver a entrar;
  - contador privado de alguien que no participa;
  - rollback y reinstalación sin perder las referencias;
  - luz pendiente que luego se aprueba;
  - luz nueva oculta;
  - visitante baneado;
  - dispositivo que ya había encendido;
  - tope de 5 por conexión;
  - activar y desactivar la participación con la clave correcta y con una incorrecta;
  - luz de origen oculta;
  - permisos del rol anon.
- `src/lib/ref.ts`, con 12 casos:
  - llegada nueva desde un enlace externo en una pestaña ya abierta;
  - WhatsApp, Instagram y Facebook;
  - navegación interna, también con www;
  - recarga;
  - dispositivo que ya encendió;
  - caducidad a los 7 días;
  - el primer enlace gana;
  - datos basura;
  - almacenamiento bloqueado.

**No probado:**
- No he podido compilar el proyecto completo (`npm run build`) ni verlo en el navegador, porque este entorno no puede instalar dependencias. El chequeo de tipos no da errores nuevos respecto a la versión anterior, pero sin los tipos de React es un chequeo parcial.
- La Edge Function, en Deno real.

Antes de producción, conviene:
1. ejecutar `npm run build`;
2. revisar la pestaña y el contador en la Preview de Vercel.

## Bloque 5: Founding Sparks (pendiente)

- Se mantiene separado. Más adelante irá en una tabla propia, por ejemplo `founding_sparks`, con el ranking histórico ya validado. Nunca irá en `ref_id`.
- `sparks.py` ya saca el ranking completo, sin límite de filas, y cuenta dispositivos distintos.
- Los nombres solo se mostrarán con permiso.
