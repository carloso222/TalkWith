# Optimizaciones (entrega 5)

Mediciones reproducibles hechas el 4 de diciembre de 2026 sobre la rama `feature/entrega-5`.
La línea base del bundle está en `bundle-antes.txt` y el resultado en `bundle-despues.txt`.

## 1a. Carga diferida de rutas y vendors en chunks propios

**Qué.** Todas las pantallas salvo Landing y Login (y el layout de la app) se cargan con `React.lazy` + `Suspense`
(`src/routes/rutasPerezosas.tsx`, fallback accesible con `role="status"` en `src/routes/CargandoPantalla.tsx`).
En `vite.config.ts`, `build.rolldownOptions.output.codeSplitting.groups` separa los vendors: Firestore, Auth, resto de
Firebase, socket.io-client y React.

**Cómo se midió.** `npm run build` y se lee la tabla de chunks (los tamaños los calcula Vite).

| Métrica | Antes | Después |
|---|---|---|
| Chunks de JS | 1 | 52 (entrada, 5 vendors, una por pantalla y piezas compartidas) |
| Chunk más grande | 1,212.07 kB (gzip 362.99 kB) | 494.46 kB (gzip 149.22 kB), `vendor-firestore` |
| Advertencia "chunks larger than 500 kB" | Sí | No (0 advertencias) |
| JS inicial (index + modulepreload de `index.html`) | 1,212.07 kB / gzip 362.99 kB | 1,026.94 kB / gzip 318.85 kB |
| Pantallas que ya no van en el JS inicial | 0 | 14 (p. ej. Canal 59.07 kB, Configuración 30.24 kB, Detalle de sesión 18.86 kB, Layout 19.02 kB) |

Nota: el JS inicial baja un 15 %, no más, porque Landing y Login ya importan el servicio de sesión, que arrastra Firebase
Auth y Firestore. Moverlos a una carga diferida real exigiría cambiar cuándo se inicia la sesión; queda fuera de esta entrega.

## 1b. Debounce de 300 ms en la búsqueda global

**Qué.** `src/pages/search/Busqueda.tsx` consulta el servicio 300 ms después de la última tecla y ya no consulta con la
caja vacía (antes `useDebounce` era de 250 ms y se llamaba al servicio también con la cadena vacía).

**Cómo se midió.** Prueba `src/pages/search/Busqueda.test.tsx` con `vi.useFakeTimers()`: se teclea "hola mundo" letra por
letra (10 cambios) y se cuentan las llamadas a `searchService.search` (mock). Comando: `npx vitest run src/pages/search`.
Para el "antes" se quitó temporalmente el debounce y la omisión de la consulta vacía y se corrió la misma prueba.

| Métrica | Antes (sin debounce) | Después |
|---|---|---|
| Llamadas al servicio al teclear "hola mundo" | 10 | 1 |
| Llamadas al montar la pantalla sin escribir | 1 (consulta vacía) | 0 |

## 1c. Resultados de búsqueda paginados en la vista (20 por tanda)

**Qué.** El servicio devuelve hasta 50 resultados y la vista los montaba todos (cada uno con avatar y texto resaltado).
Ahora pinta 20 y ofrece "Mostrar más (N)". No cambia la firma de `searchService`.
(No se paginó el historial de sesiones porque ya pagina de 6 en 6 en la vista.)

**Cómo se midió.** Misma prueba: con 50 resultados simulados se cuentan los `<li>` de la lista "Resultados" tras buscar.
Para el "antes" se fijó temporalmente el tamaño de tanda en 50.

| Métrica | Antes | Después |
|---|---|---|
| Elementos de resultado renderizados con 50 resultados | 50 | 20 (40 y 50 tras pulsar "Mostrar más") |
