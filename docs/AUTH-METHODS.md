# Cuentas y sesiones (Experimental)

Cuatro formas de tener diario. Todas apuntan al mismo usuario de Supabase; la identidad la gobierna `VITE_FAN_IDENTITY` (en Production sigue `off`).

| Forma | Qué es | Para quién | Flags |
|---|---|---|---|
| Dispositivo (invitado) | Sesión anónima de Supabase guardada en este navegador. Sin correo. | Empezar sin registrarse | `VITE_FAN_IDENTITY=on` |
| Google | OAuth (PKCE). Entrar o vincular | Cross-device rápido | `VITE_AUTH_GOOGLE=on` |
| Correo + contraseña | min. 10 caracteres | Cross-device sin proveedor externo | `VITE_AUTH_PASSWORD=on` |
| Magic link | Enlace/código por correo (requiere SES fuera de sandbox) | Cross-device sin contraseña | `VITE_AUTH_MAGIC_LINK` (por defecto on; `off` mientras SES esté en sandbox) |

## Flujos
- **Invitado → cuenta (conserva el diario):** Mis conciertos → "Keep your memories safe" → Google / correo+contraseña / enlace. Mismo usuario, mismos datos.
- **Cuenta existente en un dispositivo nuevo:** "Sign in" (Google, correo+contraseña o enlace). Entra al diario de siempre.
- **Invitado que ya tenía cuenta (nuevo):** botón "I already have an account" en la tarjeta de invitado. Avisa de cuántos conciertos hay en el invitado (no se mueven), cierra la sesión local y abre el login (`?signin=1`). El invitado queda solo en ese dispositivo.
- **Luces:** tarjeta "Connect your lightstick" en Mis conciertos y enlace "Add my concerts to this light" en el panel de la luz. La clave privada de la luz es por dominio.

## Decisiones y riesgos
- Contraseña sin confirmar correo (mientras SES esté en sandbox): el correo no está verificado y no hay recuperación de contraseña. Ajuste "Confirm email" de Supabase, global al proyecto. Volver a activarlo y activar magic link cuando SES salga de sandbox.
- No se fusionan diarios entre cuentas. Si Google/correo ya pertenece a otro diario, el vínculo falla y se guía al login.
- Interruptores de BD: `concert.identity_settings.enabled` y `concert.settings.writes` siguen en false hasta decidirlo.

## Sin probar contra servicios reales
Google, correo+contraseña con "Confirm email" off, magic link (SES sandbox), SQL en Postgres real, el flujo "I already have an account".
