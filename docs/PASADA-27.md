# Pasada 27: login, catálogo y recintos

Sin cambios en base de datos, RLS, contratos de API ni infraestructura de autenticación. Los interruptores de identidad y escritura siguen como estaban.

## Qué cambia
- **Shows (pasados y próximos):** el catálogo de cada modo se lee entero una vez (páginas de 50) y se filtra en el navegador. Los países, giras y años que se ofrecen salen de los propios conciertos, con su número; las opciones tienen en cuenta los demás filtros, así que ninguna lleva a una lista vacía.
  - País: desplegable solo con países que tienen algún show.
  - Gira: botones de colores (hasta 6 giras) o desplegable (más de 6).
  - Año: todos los años visibles a la vez (sin scroll horizontal), con el número de shows.
  - Búsqueda sin distinguir mayúsculas ni acentos; vale país en inglés ("spain").
  - "Show 25 more" en lugar de Previous/Next.
  - Si el catálogo no se puede leer entero (error o más de 1.200 shows), vuelve solo al listado anterior paginado por el servidor. Nunca se muestra una respuesta parcial.
- **Recintos:** cabecera con bandera y resumen ("3 documented shows here, 2000–2020"), cifras (pasados, próximos, años, giras) sin cortar palabras, giras con su número de shows, enlace a OpenStreetMap y a la fuente cuando hay coordenadas verificadas. Solo se muestra lo que ya está en el catálogo; no se inventa ningún dato (aforo, dirección...).
- **Login:** la tarjeta de acceso aparece debajo del título "My Shows" (antes salía encima), centrada, con una acción principal clara. Tras enviar: "Check your inbox" con el correo. Error visible solo cuando lo hay. Botones: "Sign in with email" y "Continue with Google" (sigue desactivado, con etiqueta "Soon"). La lógica de autenticación no se toca.

## Archivos
Nuevos: `src/concerts/Browse.tsx`, `facets.ts`, `region.ts`, `tests/concerts/facets.test.ts`, `docs/PASADA-27.md`.
Modificados: `venue.ts`, `VenuePage.tsx`, `Auth.tsx`, `GuestStart.tsx`, `MyShows.tsx`, `main.tsx`, `refine.css`, `tests/concerts/beta-browser-mock.py`.

## Comprobado
typecheck del frontend, `npm test` (16 + 34), `npm run build` (el mapa principal no cambia), prueba de navegador con RPC sintéticos, sin desbordes a 320/390/768/1280 px, flujos de filtros y de envío del enlace con un servidor falso.
## No comprobado
Datos reales de Supabase, el envío real del correo, Safari/iOS y el mapa real de I Was There.
