# Pasada 26 · Refinamiento visual de I Was There

Solo frontend: sin SQL, RLS, RPC, auth ni interruptores. El mapa principal y Navidad no se tocan
(el CSS nuevo vive en el chunk de I Was There; `index.html` sigue cargando los mismos chunks).

- `refine.css`: capa final con el vocabulario de las luces (navy, Manrope ligero, eyebrows espaciados, botones píldora, luz azul).
- `tours.ts`: color por gira derivado del NOMBRE de la gira (sin datos inventados) y cuenta atrás real ("In 25 days", "20 years ago").
- Shows: raíl de años (el select queda como respaldo oculto), borde de color por gira, cabeceras de año como separadores, esqueletos de carga.
- Entrada: sello "I was there · This is part of my story" al guardar asistencia, código de barras decorativo, perforaciones, estilos de impresión.
- Recinto: cifras (actuaciones, primera/última, próximas), giras, localizador con coordenadas verificadas (venue-points.json) o estado "pendiente".
- My Shows: línea de tiempo, recuerdos aprobados como cita, cifras del viaje SOLO cuando todas las noches están cargadas (nunca parciales).
- Perfil: "My Backstreet Boys Journey" + imagen compartible generada en el navegador con los datos públicos ya visibles (`Journey.ts`).
- Acceso: "Continue with Google" visible pero desactivado ("coming soon"); correo e invitado sin cambios.
- Movimiento: todo respeta `prefers-reduced-motion`.

No verificado: Edge/Vercel reales, Safari/iOS real, teclado móvil real, la imagen compartible vía Web Share en móvil.
