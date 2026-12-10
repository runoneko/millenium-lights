-- SOLO cuando decidas abrir sesiones de invitado y escritura del diario (hoy ambos en false).
-- Comprueba el estado actual:
select (select enabled from concert.identity_settings where singleton) as identity_enabled,
       (select writes  from concert.settings          where singleton) as writes;
-- Para abrirlos (descomenta). La base de datos es compartida con Producción:
-- update concert.identity_settings set enabled = true where singleton;
-- update concert.settings          set writes  = true where singleton;
-- Para cerrarlos otra vez:
-- update concert.identity_settings set enabled = false where singleton;
-- update concert.settings          set writes  = false where singleton;
