# Concert Anniversaries / On This Day (Assignment 37)

Estado: implementado en rama aislada, **apagado por defecto**, sin desplegar.

## Activar (solo Preview al principio)
1. Vercel → Settings → Environment Variables → **Preview**: `VITE_CONCERT_ANNIVERSARIES=on` (requiere `VITE_CONCERTS_DIARY=on`).
2. Redeploy del Preview. Producción no se toca hasta que se apruebe.
3. Comprobar: My Shows (con un concierto cuyo día/mes caiga en ±3/30 días) y Shows → Past shows ("On this day").

## Desactivar / rollback
- Rápido: quitar la variable (o ponerla en `off`) y redeploy. Con el interruptor apagado no se renderiza nada, no se descarga el código de aniversarios y no hay ninguna petición extra (comprobado, ver abajo).
- Retirada del código: borrar `src/concerts/anniversary/`, `tests/concerts/anniversary.test.ts`, la línea `ANNIVERSARIES` de `src/config.ts` y los tres puntos de enganche (`MyShows.tsx` prop `extra`, `main.tsx` `AnniversariesSlot`, `Browse.tsx` `OnThisDaySlot`). No hay SQL, tablas ni migraciones que revertir.

## Qué hace
- My Shows: aniversarios de las últimas 72 h y de los próximos 30 días; el del primer concierto con tratamiento especial; varios el mismo día; tarjeta compartible.
- Shows → Past shows: "On this day" con los conciertos del mismo día y mes de años anteriores (catálogo ya cargado y cacheado, sin pedir nada).
- Tarjeta 1080×1350 y 1080×1920 dibujada en el navegador (Canvas). Web Share con archivos si existe; si no, descarga; en navegadores integrados, aviso de mantener pulsada la imagen.

## Decisiones y límites
1. **Historial completo.** My Shows solo carga 25 conciertos por página y un aniversario (sobre todo "primer concierto") necesita todos. Se leen las páginas restantes con el RPC que ya existe (`concert_owner`, grupo `attended`), una vez por sesión, solo en memoria. Coste: `ceil(asistidos/25) - 1` lecturas extra si My Shows ya está en la primera página de Attended (0 hasta 25 conciertos), una más si no. Máximo 40 páginas (1.000 conciertos); por encima se oculta el "primer concierto". **Alternativa que requiere aprobación**: una función SQL que devuelva solo las fechas en una llamada.
2. **Lugar.** El catálogo no guarda estado/región: la tarjeta dice "Plainview, United States", no "Plainview, New York".
3. **29 de febrero** se celebra el 28 de febrero en años no bisiestos.
4. **Fechas.** Las fechas de concierto se tratan como fechas de calendario (nunca como instantes UTC). "Hoy" es el día del dispositivo. Nada se guarda: si un concierto se corrige, el aniversario se mueve solo.
5. **Nombre en la tarjeta.** Casilla "Add my name" desactivada por defecto, solo si el nombre está aprobado. El nombre nunca va a analítica.
6. **Sin invitación vacía.** Quien no tiene conciertos ya ve la pantalla "Every night has a story"; no se añadió una segunda invitación.
7. **Analítica** (Umami): `concert_anniversary_view`, `concert_upcoming_anniversaries_view`, `concert_anniversary_share`, `concert_anniversary_card_download`, `concert_on_this_day_click`. Solo contadores y formato; un evento de vista por carga de página. No comprobado contra Umami real.
8. **No hay trampa de foco** en el diálogo (Esc cierra, el foco entra y vuelve al botón).

## First concert (chosen by the person)
Nothing is guessed. "My first concert" is whichever attended show the person picks from the list under the anniversaries
("★ Mark your first concert"). The choice is stored in this browser only (`localStorage`, key `ml_first_concert:<account>`):
no table, no RPC, nothing sent. A different device or browser starts without a choice, and clearing site data removes it.
The chosen show gets the "First concert" sticker in My Shows and on the share card, and leads when several anniversaries fall
on the same day. A choice pointing to a show that no longer exists shows no sticker. To make the choice follow the person across
devices, the choice would have to be stored on the server (a new column or table), which this assignment excludes.
