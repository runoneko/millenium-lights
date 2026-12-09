# Experimental: catálogo y cuentas (pasadas 19–22)

## Estado del lote — 2026-12-09

- 88 conciertos históricos revisados (87 nuevos) y 52 futuros conservados: 140 filas importables, 84 recintos, 21 países.
- 213 candidatos históricos adicionales no publicados. Son pistas para revisión, no confirmaciones de actuaciones celebradas. No se incluyen en el SQL de importación.
- No es todavía un catálogo de toda la carrera. La primera cobertura es parcial y se concentra en 1999, 2017, 2019 y 2022.
- Cada registro conserva fuente, fecha local, estado, identidad del recinto y nota de revisión. Los recintos sin coordenadas comprobadas no reciben pines inventados.
- El lote no depende de almacenar resultados de Setlist.fm. Las fuentes y criterios de revisión están en los JSON. Las fechas verificadas por comparación de anuncios y taquilla deben seguir abiertas a correcciones documentadas.

## Validación local

```sh
npm ci
npm test
npm run typecheck:frontend
npm run catalog:check
VITE_CONCERTS_DIARY=on VITE_FAN_IDENTITY=on npm run build
```

Para regenerar los SQL, sin conectar con ninguna base de datos:

```sh
npm run catalog:check -- --sql scripts/catalog/seed-reviewed-dry-run.sql
npm run catalog:check -- --sql scripts/catalog/seed-reviewed-apply.sql --apply
```

El primer SQL termina en ROLLBACK; el segundo en COMMIT. Ambos insertan solamente los registros revisados y futuros. No modifican filas existentes, permisos, cuentas ni gates. Un conflicto de identidad o una coincidencia de fecha y recinto inesperada aborta la transacción. Los identificadores alternativos de un mismo recinto aún requieren revisión manual: no se garantiza la deduplicación de todos los alias históricos. No cambiar identificadores que ya tengan recuerdos asociados.

## Supabase experimental, antes de importar

Usar un proyecto aislado, no la base de producción. Una rama de Vercel Preview por sí sola no aísla los datos. Mantener el esquema `concert` fuera de los esquemas expuestos por PostgREST.

1. Preparar el esquema de luces del proyecto de pruebas y aplicar las migraciones de conciertos e identidad en orden: `2026-12-08_concerts.sql` y `2026-12-09_fan_identity.sql`. Revisar previamente `docs/concerts-operations.md` y `docs/FAN-IDENTITY-DEPLOYMENT.md`; no repetir migraciones ya aplicadas.
2. Ejecutar `scripts/catalog/staging-preflight.sql` para comprobar los objetos básicos. No cambia datos. Si falta algún objeto, parar.
3. Ejecutar `scripts/catalog/seed-reviewed-dry-run.sql` en SQL Editor del proyecto de pruebas. Confirmar que no hay errores antes de ejecutar el SQL de commit. Esta prueba debe hacerse con PostgreSQL real; el entorno de desarrollo usado para este lote no dispone de él.
4. Ejecutar `scripts/catalog/seed-reviewed-apply.sql` solo en ese proyecto. Revisar recuentos, fechas y recintos. La interfaz consulta los RPC de la base de datos: añadir JSON al repositorio no basta para poblar el catálogo real.

## Activar y comprobar cuentas reales

Configurar URL y clave pública/anon de la base de pruebas tanto para Millennium Lights (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) como para el módulo (`VITE_CONCERTS_URL`, `VITE_CONCERTS_ANON_KEY`). Verificar la configuración efectiva del frontend y de las funciones de API. Las luces y los conciertos deben compartir base por la relación de identidad. Nunca exponer la service role key.

En Authentication:

- Habilitar anonymous sign-ins y manual linking; revisar límites y protección contra abuso.
- Configurar CAPTCHA Turnstile del lado de Auth, con su secreto en Supabase y la clave pública correspondiente `VITE_TURNSTILE_SITE_KEY` en el build. El dominio experimental debe estar permitido.
- Habilitar Email y configurar SMTP. Mantener verificación de correo y `{{ .ConfirmationURL }}` en plantillas Magic Link / Change Email. `{{ .Token }}` es opcional para el flujo por código.
- Configurar Site URL y redirects del dominio experimental exacto: `https://YOUR-HOST/i-was-there?tab=my-shows` y `https://YOUR-HOST/concerts-and-events/show/**`. No permitir dominios arbitrarios.
- Activar `VITE_CONCERTS_DIARY=on`, `VITE_FAN_IDENTITY=on`; mantener `CONCERTS_INDEX=off` y redeploy.
- Tras comprobar la migración y el catálogo, abrir los gates únicamente en el proyecto aislado:

```sql
select * from concert.settings;
select * from concert.identity_settings;
update concert.settings set writes=true where singleton;
update concert.identity_settings set enabled=true where singleton;
```

Prueba manual: entrar sin cuenta, guardar un concierto, enlazar una luz de prueba, vincular un email propio, abrir el enlace en el navegador que lo solicitó (PKCE), verificar que conserva el diario y solicitar un nuevo enlace desde otro dispositivo. Utilizar otra cuenta de prueba para comprobar que no puede editar ni ver recuerdos privados de la primera. No crear usuarios ficticios como si fuesen fans reales. No publicar perfiles sin su consentimiento.

## Pendientes

No se ha conectado a Supabase, enviado correos, ejecutado el SQL contra PostgreSQL ni probado visualmente el navegador. Los 50 tests y el build experimental son comprobaciones locales, no certificación del flujo real. La eliminación segura de cuentas anónimas sigue pendiente. Completar recintos sin coordenadas y catálogo histórico, comprobar sugerencias existentes, construir un panel de revisión si se necesita y ampliar estadísticas personales (pasadas 23–25). Mantener indexación desactivada hasta revisar las rutas históricas y sus identificadores. No se ha modificado producción.
