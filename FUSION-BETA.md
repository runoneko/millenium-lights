# Fusión Navidad + Experimental → beta (10 dic 2026)

Árbol = Experimental completo + todo lo de Navidad (fusión a tres bandas contra el main original; 3 conflictos resueltos a mano: App.tsx, LightPanel.tsx, styles.css, conservando ambas partes).

## Cambios de esta pasada
- "What's new": se quita el contador "Since your last visit", los avisos de crecimiento y las novedades antiguas. El panel ahora cuenta (1) el evento de Navidad (Mailroom hasta el 25, sorpresa el 25, Mailbag del 25 al 6 ene) y (2) I Was There (beta). `NEWS.id = 2026-12-beta`, así que el punto de aviso vuelve a salir una vez.
- Primera visita (una sola vez por dispositivo, `ml_nudge`): el cielo arranca en dusk y sale una tarjeta "I Was There · now in beta" con "Explore concerts" / "Maybe later". Al cerrar, vuelve el modo guardado (o Now). Si pulsa "Explore concerts" y no había elegido modo, los conciertos arrancan en dusk. Solo si `VITE_CONCERTS_DIARY=on`.
- XmasDay: el estado inicial de `useFestive` es false en servidor y en el primer render del cliente (evita desajuste de hidratación).

## Antes de desplegar
1. SQL: `2026-12-11_christmas_lightstick.sql` (Navidad), `2026-12-11_memory_1000.sql`, `seed-fechas-nuevas-editor.sql`.
2. Vercel Preview: `VITE_CONCERTS_DIARY=on`, `VITE_FAN_IDENTITY=on`, `VITE_AUTH_GOOGLE=on`, `VITE_AUTH_PASSWORD=on`, `VITE_AUTH_MAGIC_LINK=off`, `VITE_MAP_PROVIDER=maplibre`. Nunca `VITE_XMAS_PREVIEW` en Production.
3. Supabase: Anonymous sign-ins on. Interruptores `identity_settings.enabled` y `settings.writes` solo cuando decidas.
4. Production: borrar `App.tsx` suelto en la raíz si existe; este árbol ya trae `i-was-there.html` y `concerts-and-events.html` con `src/concerts`.

## No probado
Todo contra servicios reales (Google, contraseña, SQL, SES). La tarjeta y el panel solo se vieron en un build local de pruebas sin mapa. El error de React #418 sigue sin localizar (puede ser previo a esta fusión).
