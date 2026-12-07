# TalkWith

Plataforma de comunidades con canales de texto y voz, subtítulos en vivo, transcripción con búsqueda y grabación con consentimiento.

| | |
|---|---|
| **Aplicación** | **https://talkwith-8a9l.onrender.com** |
| Servidor de tiempo real (Socket.io) | https://talkwith-ju3p.onrender.com |
| Repositorio | https://github.com/carloso222/TalkWith |
| Documento del proyecto | [documentacion.pdf](documentacion.pdf) |
| Presentación | [docs/presentacion.pdf](docs/presentacion.pdf) |

**Integrantes:** Diego Gómez ([DiegoGom05](https://github.com/DiegoGom05)) · Isaian Ayala ([Isaian000](https://github.com/Isaian000)) · Carlos Olmedo ([carloso222](https://github.com/carloso222))

**Usuarios de prueba por rol.** Los roles son por servidor. Los tres usuarios son miembros del servidor de demostración **«Proyecto TalkWith»**, cada uno con su rol. Las contraseñas se entregan junto con la liga del repositorio y no se publican aquí.

| Rol | Correo | Qué puede hacer |
|---|---|---|
| Propietario | `carlos.prueba1@gmail.com` | Todo: configuración del servidor, CRUD de canales, roles de los demás, invitaciones y eliminar el servidor |
| Administrador | `carlos.prueba3@gmail.com` | Configuración y CRUD de canales; retira miembros, pero no cambia roles ni borra el servidor |
| Miembro | `carlos.prueba2@gmail.com` | Chatea, adjunta archivos, entra a voz, graba con consentimiento y consulta el historial; en `/ajustes` ve la vista 403 |

También se puede entrar con **Continuar con Google**: la cuenta nueva no tiene servidores hasta que crea uno o la invitan.

### Resumen de las entregas

| Tema | Dónde está |
|---|---|
| Cómo correr el proyecto | [Instalación](#instalación) y [Cómo correrlo](#cómo-correrlo): `npm install`, `npm run dev` y, en otra terminal, `cd server && npm run dev` |
| Cómo correr las pruebas | [Pruebas](#pruebas): `npm test`, `npm run test:coverage`, `npm run test:reglas`, `cd server && npm test`, `npm run test:responsivo` y `npm run e2e` |
| Variables de entorno | [Variables de entorno](#variables-de-entorno): `.env` (frontend, solo valores públicos), `.env.e2e` (pruebas) y `server/.env` (secretos del servidor) |
| Roles y permisos | [Autenticación y permisos](#autenticación-y-permisos-entrega-3): propietario, admin y miembro por servidor, aplicados en las reglas de Firestore, los servicios y la interfaz |
| Contrato de eventos | [server/README.md — Eventos de Socket.io](server/README.md#eventos-de-socketio): chat, salas de voz, señalización WebRTC, grabación, adjuntos, escritura y presencia |
| Despliegue | [Despliegue en producción](#despliegue-en-producción) |
| Problemas conocidos | [Problemas conocidos](#problemas-conocidos) |

## Qué es

Es una app web tipo Discord: servidores con canales de texto y voz, llamadas de voz P2P con WebRTC, subtítulos en vivo generados en el navegador (Web Speech API), transcripciones con autor y hora que se pueden buscar, archivos adjuntos en el chat y grabación de la llamada (MediaRecorder) que solo empieza cuando **todas** las personas aceptan. El procesamiento de voz y la grabación ocurren en el cliente; no hay servidor de medios.

- Diseño: [Figma — TalkWith Mockups](https://www.figma.com/design/Qzs5kauHqUQsE5qQSLn60H/TalkWith-%E2%80%94-Mockups--Copy-?node-id=1-2) (pantallas 01–29)
- Equipo: Diego Gómez, Isaian Ayala, Carlos Olmedo

| Capa | Tecnología |
|---|---|
| Frontend | React 19, Vite 8, TypeScript estricto, Tailwind 4, Zustand, React Router |
| Datos y sesión | Firebase Auth (Google y correo/contraseña) y Cloud Firestore |
| Tiempo real | Escuchas de Firestore (`onSnapshot`) y servidor Node + Express + Socket.io (`server/`) |
| Voz | WebRTC P2P en malla, con STUN y TURN opcional |
| Audios grabados y adjuntos | Supabase Storage, bucket privado; la llave solo vive en el servidor |
| Hosting | Render: sitio estático (frontend) y servicio web Node (Socket.io) |

## Despliegue en producción

### Por qué Render

- **Un solo lugar para las dos piezas.** El frontend es un sitio estático, pero el servidor de Socket.io necesita un proceso Node que corra todo el tiempo con WebSockets. Vercel, Netlify y Firebase Hosting solo sirven la parte estática (o funciones que se apagan), así que de todos modos el servidor tenía que ir a otro lado. En Render los dos servicios se configuran igual, con la misma integración de GitHub y el mismo panel de variables.
- **HTTPS y CDN incluidos** en el sitio estático, sin costo y sin tarjeta.
- **Despliegue desde `main` condicionado al CI**, con la integración de Git de Render (ver abajo), sin escribir un workflow aparte.
- Desventaja conocida: en el plan gratis el servidor se duerme tras unos 15 minutos sin uso y tarda unos 50 s en despertar (ver [Problemas conocidos](#problemas-conocidos)). El sitio estático no se duerme.

### Cómo está configurado

| | Sitio estático (frontend) | Servicio web (servidor de Socket.io) |
|---|---|---|
| URL | https://talkwith-8a9l.onrender.com | https://talkwith-ju3p.onrender.com |
| Rama | `main` | `main` |
| Directorio raíz | (raíz del repo) | `server` |
| Build | `npm ci && npm run build` | `npm ci` |
| Publica / arranca | carpeta `dist` (build de producción de Vite, no el servidor de desarrollo) | `npm start` (`node src/index.js`) |
| Auto-Deploy | **After CI Checks Pass** | **After CI Checks Pass** |

**Rutas al recargar.** La app es una SPA con React Router, así que el sitio tiene una regla de reescritura en *Redirects/Rewrites*: origen `/*`, destino `/index.html`, acción **Rewrite**. Con ella, recargar o abrir una liga directa como `/login` o `/app/unirse/<código>` responde `index.html` con código 200 y React Router muestra la pantalla correcta. Los archivos que sí existen (`/assets/*.js`, `/robots.txt`) se sirven tal cual, porque Render solo aplica la regla cuando no hay archivo.

**Despliegue automático.** Cada merge a `main` dispara el workflow de CI (`.github/workflows/ci.yml`): «Lint, build y pruebas», «Pruebas del servidor (Socket.io)» y «Pruebas de reglas (emulador)». Con *Auto-Deploy: After CI Checks Pass*, Render espera a que los tres terminen en verde y solo entonces despliega el commit; si alguno falla, producción se queda en la versión anterior.

### Configuración por ambiente

Nada de esto está en el código: en local sale de los archivos `.env` (que no se suben) y en producción de **Render → Environment** de cada servicio.

| Servicio | Variables | ¿Secreta? |
|---|---|---|
| Sitio estático | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | No. Es la configuración web pública de Firebase; la seguridad la ponen las reglas de Firestore |
| Sitio estático | `VITE_SOCKET_URL=https://talkwith-ju3p.onrender.com`, `VITE_USE_EMULATORS=false` | No |
| Servidor | `CLIENT_URL=https://talkwith-8a9l.onrender.com`, `FIREBASE_PROJECT_ID` | No |
| Servidor | `FIREBASE_SERVICE_ACCOUNT`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | **Sí.** Solo viven en el servidor; nunca en el frontend ni en el repo |

Las `VITE_*` se incrustan en el bundle durante el build, así que todo lo que lleva ese prefijo es público: por eso el frontend solo tiene la configuración web de Firebase y la URL del servidor. Las llaves que dan acceso total (cuenta de servicio de Firebase y llave *secret* de Supabase) solo las tiene el servidor, que firma enlaces temporales para subir y descargar archivos.

### Qué se configuró fuera del código

| Dónde | Qué | Por qué |
|---|---|---|
| Firebase → Authentication → Settings → **Authorized domains** | Se agregó `talkwith-8a9l.onrender.com` | Sin él, `signInWithPopup` de Google falla con `auth/unauthorized-domain` en producción |
| Firebase → Authentication → **Sign-in method** | Google y Correo/contraseña activados | Los dos métodos de inicio de sesión |
| Servidor → `CLIENT_URL` (**CORS**) | `https://talkwith-8a9l.onrender.com` | Socket.io y Express solo aceptan conexiones de ese origen |
| Render → sitio estático → **Redirects/Rewrites** | `/*` → `/index.html` (Rewrite) | Rutas de la SPA al recargar |
| Render → ambos servicios → **Auto-Deploy** | After CI Checks Pass | Solo se despliega si pasa el CI |
| Supabase → Storage | Bucket privado `grabaciones` (audios y carpeta `adjuntos/`) | Los archivos solo se leen con enlaces firmados que da el servidor a quien tiene permiso |

Firestore no necesita CORS ni dominios: el SDK habla directo con Google y las reglas validan el token.

### Verificación en producción

Las e2e corren contra la URL pública poniendo `E2E_BASE_URL=https://talkwith-8a9l.onrender.com` en `.env.e2e`:

```bash
npx playwright test sesion crud-canales   # mínimo pedido
npm run e2e                               # todos los flujos
```

## Instalación

Necesitas Node.js 20 o más reciente. Para los emuladores y las pruebas de reglas también necesitas Java 21.

```bash
npm install                 # frontend
cd server && npm install    # servidor de Socket.io
cp .env.example .env        # y llénalo; crea también server/.env (ver «Variables de entorno»)
```

## Cómo correrlo

**Frontend**

```bash
npm run dev      # http://localhost:5173
npm run build    # revisa tipos y genera dist/
npm run preview  # sirve dist/ en http://localhost:4173
npm run lint
```

**Servidor de Socket.io** (chat, salas de voz, señalización WebRTC y grabación). Detalles en [server/README.md](server/README.md).

```bash
cd server
npm run dev      # http://localhost:3000
```

**Emuladores de Firebase** (para trabajar sin tocar el proyecto real). Pon `VITE_USE_EMULATORS=true` en `.env`.

```bash
npm run emuladores                       # Auth, Firestore y Storage con el proyecto demo-talkwith
npm run sembrar -- --uid=<uid>           # datos de ejemplo para un usuario que ya entró con el emulador
```

Para entrar a la app, ve a `/login` y pulsa **Continuar con Google**, o entra con correo y contraseña (o crea una cuenta con «Crea una»). Para usar correo en el proyecto real, el proveedor **Correo electrónico/contraseña** debe estar activado en Firebase Console > Authentication > Método de acceso.

## Variables de entorno

Ningún archivo `.env` se sube al repo (están en `.gitignore`). Hay plantillas en `.env.example` y `.env.e2e.example`; las variables de `server/.env` están en la tabla de abajo.

**`.env` (frontend).** Las `VITE_*` terminan dentro del bundle, así que aquí no va nada secreto.

| Variable | Para qué |
|---|---|
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | Configuración web de Firebase (Consola > Configuración del proyecto > Tus apps > Web) |
| `VITE_USE_EMULATORS` | `true` para usar los emuladores locales |
| `VITE_SOCKET_URL` | URL del servidor de Socket.io (por defecto `http://localhost:3000`) |
| `VITE_TURN_URL`, `VITE_TURN_USUARIO`, `VITE_TURN_CLAVE` | Opcionales: servidor TURN para redes que bloquean la conexión directa |

**`.env.e2e` (pruebas e2e).** `E2E_BASE_URL` (vacía = Playwright levanta Vite en el puerto 5174), `E2E_FIREBASE_*` (la misma configuración web del proyecto contra el que se prueba), `E2E_SOCKET_URL`, y el correo y la contraseña de dos usuarios de prueba: `E2E_PROPIETARIO_CORREO`/`E2E_PROPIETARIO_CONTRASENA` y `E2E_MIEMBRO_CORREO`/`E2E_MIEMBRO_CONTRASENA`. En CI van en GitHub Secrets.

**`server/.env` (servidor).**

| Variable | Para qué |
|---|---|
| `PORT` | Puerto (Render lo pone solo) |
| `CLIENT_URL` | Dominios del frontend que pueden conectarse, separados por coma |
| `FIREBASE_PROJECT_ID` | Id del proyecto de Firebase |
| `FIREBASE_SERVICE_ACCOUNT` | **Secreta, solo producción.** El JSON de la cuenta de servicio de Firebase en una sola línea (Consola > Configuración > Cuentas de servicio > Generar nueva clave privada). Con ella `firebase-admin` valida los tokens de los clientes y escribe en Firestore. Con emuladores no hace falta |
| `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST` | Solo con emuladores (`127.0.0.1:8080` y `127.0.0.1:9099`) |
| `SUPABASE_URL` | URL del proyecto de Supabase donde se guardan los audios |
| `SUPABASE_SERVICE_KEY` | **Secreta.** Llave *secret* (`sb_secret_…`) o `service_role` de Supabase. El servidor la usa para crear enlaces firmados de subida y de reproducción (1 hora) sobre el bucket privado. Nunca va en el frontend |

## Usuarios de prueba

Están al inicio de este README. Las e2e usan el propietario y el miembro: sus correos y contraseñas van en `.env.e2e` (`E2E_PROPIETARIO_*` y `E2E_MIEMBRO_*`), que no se sube al repo.

## Pruebas

| Tipo | Comando | Qué usa |
|---|---|---|
| Unitarias y de componentes | `npm test` | Vitest + Testing Library. Simulan Firebase y el socket (no hacen peticiones reales) |
| Cobertura | `npm run test:coverage` | Vitest + `@vitest/coverage-v8` sobre `src/services`, `src/guards` y `src/lib`. Falla si baja del 60 %. Reporte HTML en `coverage/index.html` |
| Reglas de Firestore | `npm run test:reglas` | Emulador de Firebase (necesita Java 21) |
| Servidor de Socket.io | `cd server && npm test` | `node --test` |
| Responsivo a 375 px | `npm run test:responsivo` | Playwright contra `npm run preview`: revisa que `/`, `/login` y `/registro` no tengan scroll horizontal ni errores de consola, y guarda capturas en `docs/capturas/movil/` |
| Punta a punta (e2e) | `npm run e2e` | Playwright contra la **API real** (Firebase Auth + Firestore) |

### Pruebas e2e (Playwright)

**Preparación (una sola vez):**

1. `npx playwright install chromium`
2. Copia `.env.e2e.example` como `.env.e2e` y llénalo con:
   - La configuración web del proyecto de Firebase.
   - El correo y la contraseña de los dos usuarios de prueba: un **propietario** y un **miembro**.
   - `.env.e2e` está en `.gitignore`. En CI esos valores van en GitHub Secrets.
3. Los dos usuarios de prueba deben existir en Firebase Auth (correo y contraseña) y haber completado su perfil en `/registro` una vez.

**Cómo correrlas:**

```bash
npm run e2e          # todas, en modo headless
npm run e2e:ui       # con la interfaz de Playwright
npm run e2e:reporte  # abre el último reporte HTML
```

Si `E2E_BASE_URL` está vacía, Playwright levanta la app con Vite en `http://localhost:5174`. La conecta al mismo proyecto de Firebase de `.env.e2e` (las variables del proceso tienen prioridad sobre `.env` y `.env.local`). Para probar un despliegue, pon su URL en `E2E_BASE_URL`.

**Flujos** (carpeta `e2e/`):

| Archivo | Flujo |
|---|---|
| `crud-canales.spec.ts` | **CRUD completo.** Inicia sesión **por la interfaz**, crea un canal, lo ve en la lista, lo edita y lo elimina con confirmación (primero cancela). Además revisa en Firestore que cada cambio sí se guardó |
| `sesion.spec.ts` | **Sesión y redirección.** Sin sesión, una ruta privada manda a `/login` y, al entrar, regresa a esa ruta. Con credenciales inválidas se queda en el login con «Correo o contraseña incorrectos.» y comprueba la respuesta 400 real de Firebase Auth |
| `permisos.spec.ts` | **Permisos.** El miembro no ve «Configuración del servidor», «Invitar personas» ni «Crear canal», y `/ajustes` le muestra la vista 403. El propietario sirve de control: él sí ve esos botones |
| `tiempo-real.spec.ts` | **Tiempo real.** Abre dos sesiones a la vez. El propietario crea y borra un canal, y la barra lateral del miembro lo muestra y lo quita sin recargar la página |

**Reglas que siguen:**

- **No se simula la red.** `page.waitForResponse` solo se usa para revisar la respuesta real de Firebase Auth, no para reemplazarla.
- **Cada prueba crea sus propios datos.** Antes de empezar crea en Firestore un servidor con nombre único (`E2E-<timestamp>`), con su invitación y, si la prueba lo necesita, con el miembro dentro. Al terminar lo borra aunque la prueba falle: borra canales, miembros e invitación, y elimina el servidor con su lápida, como exigen las reglas. Por eso las pruebas pueden correr varias veces seguidas, en paralelo y en cualquier orden. Este código está en `e2e/soporte/api.ts` y `e2e/soporte/fixtures.ts`.
  - Solo queda la membresía del propietario de cada servidor borrado, porque las reglas no dejan que nadie la borre. Sin el servidor ya no se puede leer.
- **Login por la API.** `e2e/auth.setup.ts` inicia sesión con el SDK de Firebase desde Node y guarda el `storageState` de cada rol con el usuario en `localStorage`. Al cargar, Firebase Auth lo pasa a IndexedDB. El login por la interfaz se prueba en `crud-canales.spec.ts` y `sesion.spec.ts`.
- **Todos los flujos corren contra la API real**, incluido el de tiempo real. El flujo `tiempo-real.spec.ts` comprueba las **escuchas de Firestore** (`onSnapshot`), que son la API real de la que la app lee las listas en vivo; **no** prueba Socket.io. Por eso no hace falta levantar el servidor de Socket.io ni un servidor de prueba. El chat y las salas de voz por Socket.io se prueban en `server/` con `node --test`.
- **Margen de espera en tiempo real.** Lo que cruza de una sesión a otra se espera hasta 45 s. Firestore lo entrega en unos 150 ms (medido desde Node), pero el canal de streaming del navegador a veces lo retiene de 15 a 30 s.

## Optimizaciones (Entrega 5)

Cada una se midió antes y después. Detalle y método en [docs/medicion/optimizaciones.md](docs/medicion/optimizaciones.md); salida completa del build en `docs/medicion/bundle-antes.txt` y `bundle-despues.txt`.

| Optimización | Métrica | Antes | Después |
|---|---|---|---|
| Carga diferida de rutas (`React.lazy` + `Suspense`, fallback con `role="status"`) y vendors en chunks propios (`codeSplitting` de Rolldown) | Chunk más grande | 1,212.07 kB (gzip 362.99 kB) | 494.46 kB (gzip 149.22 kB) |
| | JS inicial (`index` + `modulepreload`) | 1,212.07 kB (gzip 362.99 kB) | 1,026.94 kB (gzip 318.85 kB) |
| | Advertencia «chunks larger than 500 kB» | Sí | No (build sin advertencias) |
| Debounce de 300 ms en la búsqueda global | Consultas al teclear «hola mundo» | 10 | 1 |
| Resultados de búsqueda de 20 en 20 («Mostrar más») | Elementos renderizados con 50 resultados | 50 | 20 |
| Fuente de Google sin bloquear el primer pintado (`media="print"` + `onload`, con `preconnect`) | Recursos que bloquean el render en `/login` (ahorro estimado por Lighthouse) | 2: fuente + CSS propio (1,200 ms) | 1: solo el CSS propio (150 ms) |

El JS inicial baja solo un 15 % porque Landing y Login ya importan el servicio de sesión, que arrastra Firebase Auth y Firestore. Las 14 pantallas con sesión sí salieron del bundle inicial.

## Lighthouse (móvil)

Build de producción (`npm run build && npm run preview`), Lighthouse 12 en modo móvil por defecto con `--chrome-flags="--headless=new"`. Los reportes completos están en `docs/lighthouse/`:

| Vista | Antes | Después |
|---|---|---|
| `/` (landing) | [HTML](docs/lighthouse/antes/landing.report.html) · [JSON](docs/lighthouse/antes/landing.report.json) | [HTML](docs/lighthouse/despues/landing.report.html) · [JSON](docs/lighthouse/despues/landing.report.json) |
| `/login` | [HTML](docs/lighthouse/antes/login.report.html) · [JSON](docs/lighthouse/antes/login.report.json) | [HTML](docs/lighthouse/despues/login.report.html) · [JSON](docs/lighthouse/despues/login.report.json) |

Para regenerarlos, con el preview corriendo:

```bash
npx lighthouse@12 http://localhost:4173/ --output=html --output=json --output-path=docs/lighthouse/despues/landing --chrome-flags="--headless=new"
npx lighthouse@12 http://localhost:4173/login --output=html --output=json --output-path=docs/lighthouse/despues/login --chrome-flags="--headless=new"
```

| Vista | Momento | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---|---|---|
| `/` (landing) | Antes | 74 | 94 | 100 | 82 |
| `/` (landing) | Después | **85** | **100** | 100 | **100** |
| `/login` | Antes | 67 | 95 | 100 | 82 |
| `/login` | Después | **75** | **100** | 100 | **100** |

Qué subió los puntajes: contraste de los tokens `primary` y `recording` (AA), `<meta name="description">`, `robots.txt`, carga diferida de rutas y la fuente sin bloquear el pintado.

**`/login` no llega a la meta de Performance ≥ 80 (queda en 75–76 en tres corridas).** Su LCP es de unos 5.2 s y el 91 % es *render delay*: el texto aparece hasta que el navegador termina de descargar y ejecutar el JS inicial, que incluye `vendor-firestore` (494 kB). La pantalla de login espera a que Firebase Auth diga si ya hay una sesión, y el servicio de sesión importa Firestore para leer el perfil. Bajar de ahí exige cargar Firestore de forma diferida, es decir, cambiar cómo se inicia la sesión en `src/lib/firebase.ts` y en todos los servicios; no se hizo porque esta es la última entrega antes de la presentación y el riesgo de romper el login era alto.

## Problemas conocidos

- **El servidor de Render se duerme.** En el plan gratis, tras unos 15 minutos sin uso el servidor de Socket.io se apaga y la primera conexión tarda unos 50 s en despertarlo. Mientras tanto la app carga y el login funciona (es Firebase), pero el chat, la voz y los adjuntos esperan al servidor. Antes de una demo hay que abrir la app unos minutos antes.
- **Supabase gratis se pausa tras 7 días sin uso.** Si nadie usa el proyecto en una semana, las grabaciones no suben ni se reproducen hasta reactivarlo en el panel de Supabase.
- **Los subtítulos solo funcionan en Chrome y Edge.** Firefox y Safari no tienen la Web Speech API de reconocimiento; la llamada funciona, pero sin subtítulos.
- **WebRTC P2P recomendado hasta 6 personas.** Cada par abre su propia conexión (malla); con más gente sube mucho el consumo de red y CPU.
- **El login con Google no se automatiza en e2e.** Google bloquea navegadores automatizados; las e2e entran con correo y contraseña, y Google se prueba a mano.
- **`/login` tiene Performance 75 en Lighthouse móvil** (ver la sección anterior).
- Las salas de voz viven en memoria del servidor: si se reinicia, las sesiones abiertas se quedan sin hora de fin.
- En algunas redes (por ejemplo, la de la escuela) la llamada necesita un servidor TURN (`VITE_TURN_*`).

## Tecnologías

React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Zustand y lucide-react (los mismos iconos del Figma).

## Estructura

```
src/
  components/
    ui/          Button, Field, Modal, Avatar, Badge, Switch, Checkbox, Dropdown, Highlight, ServerIcon, Logo
    layout/      AppLayout, ServerBar, ChannelSidebar, TopBar, UserPanel, DemoPanel
    feedback/    ToastHost, ConfirmHost
  pages/         una carpeta por sección (auth, dashboard, channels, voice, history...)
  hooks/         "directivas": useAutoScroll, useClickOutside, useDebounce, useHotkey...
  services/      acceso a datos: Firebase Auth, Firestore y Socket.io (las pantallas solo usan esto)
  guards/        ProtectedRoute, GuestRoute, MemberGuard, RoleGuard, Can
  routes/        AppRouter.tsx (mapa de rutas ↔ pantallas del Figma)
  store/         Zustand: authStore (sesión de Firebase Auth), datosStore (caché de Firestore), uiStore (toasts y confirmaciones)
  types/         modelo de datos (sección 4.1 de la planeación)
  mocks/         datos de ejemplo con los mismos nombres del Figma
  lib/           rutas centralizadas (lib/routes.ts) y helper cn()
```

## Lo que pide la entrega y dónde está

La entrega usa términos de Angular. En React se cubren así:

| Pide la entrega | En este proyecto |
|---|---|
| Componentes | `src/components` y `src/pages` |
| Directivas | Hooks personalizados en `src/hooks` y el componente `<Can roles={[...]}>`, que muestra u oculta contenido según el rol (como un `*ngIf` de permisos) |
| Servicios | `src/services`: servidores, miembros, canales, invitaciones y sesiones de voz viven en Firestore; las salas de voz usan Socket.io (`server/`). El resto todavía devuelve datos de `mocks/` en una Promise |
| Guardias / Middlewares | `src/guards`: `ProtectedRoute` (sesión), `GuestRoute` (ya hay sesión), `MemberGuard` (pertenece al servidor) y `RoleGuard` (propietario o admin) |
| Rutas | `src/routes/AppRouter.tsx` con React Router |
| Mensajes de confirmación | `useUiStore().confirm({...})`. Nunca borra nada: al aceptar solo se muestra un toast |
| Notificaciones | `useUiStore().notify('exito' \| 'info' \| 'error', titulo, descripcion)` |

## Autenticación y permisos (Entrega 3)

### Proveedor elegido: Firebase Auth

Usamos **Firebase Auth** (la opción BaaS) con dos formas de entrar: **Google** y **correo y contraseña** (con correo de verificación y restablecimiento de contraseña).

Por qué:

- **Ya usamos Firebase.** Los datos viven en Firestore y sus reglas de seguridad entienden el token de Firebase Auth (`request.auth.uid`) sin que tengamos que escribir un backend de autenticación.
- **No guardamos contraseñas.** Firebase las guarda con hash (scrypt) y se encarga de la verificación de correo, el restablecimiento de contraseña y el bloqueo por demasiados intentos. Con una API propia tendríamos que hacer todo eso nosotros (bcrypt, emitir y renovar JWT, guardar sesiones).
- **Un solo token para todo.** El servidor de Socket.io (`server/`) valida el mismo token con `firebase-admin`, así que no hay dos sistemas de sesión.
- **Descartamos la API simulada** porque la entrega final necesita autenticación real.

### Cómo funciona la sesión

1. **Inicio de sesión.** `Login.tsx` llama a `src/services/authService.ts`, que usa Firebase Auth (`signInWithPopup` para Google, `signInWithEmailAndPassword` y `createUserWithEmailAndPassword` para correo).
2. **Token.** Firebase entrega un *ID token* (un JWT que dura una hora) y un *refresh token*. El SDK los guarda en el navegador y renueva el ID token solo antes de que venza.
3. **Estado de la app.** `src/lib/sesion.ts` escucha `onAuthStateChanged`. Cuando hay usuario, se asegura de que exista su perfil en `usuarios/{uid}`, lo guarda en `authStore` y abre las escuchas de Firestore. Cuando no hay usuario, `limpiarEstadoLocal()` vacía los stores, cierra las escuchas y desconecta el socket. La lógica de sesión vive solo en `authService`, `authStore` y `lib/sesion.ts`, no en los componentes.
4. **Recargar la página.** Firebase restaura la sesión guardada; mientras tanto `ProtectedRoute` muestra la pantalla de carga en lugar de mandar al login.
5. **Usuario actual.** El nombre y el avatar se ven en el panel de usuario (abajo a la izquierda) y en Perfil.
6. **Cerrar sesión.** `authStore.logout()` cierra la sesión en Firebase, se limpia el estado local y la app redirige a `/login`.
7. **Sesión expirada o inválida.** Si Firebase invalida la sesión (por ejemplo, la cuenta se deshabilitó o se revocó) o llega un 401, `onAuthStateChanged` avisa que ya no hay usuario. `lib/sesion.ts` revisa si la persona pulsó «Cerrar sesión» (`authStore.cerrandoSesion`); si no fue así, deja en `authStore.avisoLogin` el mensaje «Tu sesión expiró o ya no es válida. Vuelve a iniciar sesión.». `ProtectedRoute` manda al login recordando la página, y el login muestra ese mensaje hasta el siguiente intento.

### Cómo viaja el token

Nunca se agrega el token a mano en cada llamada:

| Hacia | Cómo se manda | Quién lo valida |
|---|---|---|
| Firestore | El SDK de Firebase lo adjunta solo en cada lectura y escritura | Las reglas de `firestore.rules` (`request.auth.uid`) |
| Servidor de Socket.io | `src/lib/socket.ts` lo pide con `obtenerTokenSocket()` en cada conexión y reconexión (opción `auth` de socket.io) | `server/src/app.js` con `verifyIdToken` de `firebase-admin`; sin token o con uno inválido rechaza la conexión |

**Errores en un solo lugar.** `src/services/firestore/errores.ts` convierte los errores de Firestore en un `ApiError`: `unauthenticated` en **401** y `permission-denied` en **403**. `manejarError` (`src/services/errores.ts`) es el único lugar que los maneja:

| Estado | Qué pasa |
|---|---|
| **401** (sin sesión o token inválido) | Llama al manejador que registra `lib/sesion.ts`, que cierra la sesión. El login muestra «Tu sesión expiró…» (no hay toast) |
| **403** (sin permiso) y los demás | Toast con el mensaje del error, por ejemplo «No tienes permiso para hacer esto.» |

Al 401 se llega desde tres lados: los servicios de Firestore (`aApiError`), la escucha de membresías (`firestore/escuchas.ts`) y el socket. Cuando el servidor de Socket.io responde `token-invalido`, `lib/socket.ts` primero le pide a Firebase un token nuevo: si Firebase no puede renovarlo, la sesión ya no sirve y manda el 401 a `manejarError`; si lo renueva, reintenta una vez. Así un problema del servidor de voz no saca a nadie de su sesión.

**Llaves y secretos.** Ninguna llave se sube al repositorio. `.env.example` lista las variables del frontend sin valores reales, y [server/README.md](server/README.md) explica las del servidor. La cuenta de servicio de Firebase se guarda fuera del repo.

### Roles

Los roles son **por servidor**: la misma persona puede ser propietaria de un servidor y miembro de otro.

| Rol | Quién lo tiene |
|---|---|
| **Propietario** | Quien crea el servidor |
| **Admin** | Alguien a quien el propietario se lo asignó |
| **Miembro** | Quien entra con una invitación |

**De dónde sale el rol.** Del documento `servidores/{servidorId}/miembros/{uid}` en Firestore, que se lee con la sesión de la persona (hace el papel de un endpoint `/me` por servidor). No está escrito en el código ni se elige desde la interfaz.

La excepción es el **Modo demo** (botón del matraz), que permite simular el rol *miembro* para mostrar las guardias. Solo funciona con `npm run dev` (`import.meta.env.DEV`): en la versión compilada se ignora, y de todos modos las reglas de Firestore siguen usando el rol real.

### Qué puede hacer cada rol

| Acción | Propietario | Admin | Miembro |
|---|:-:|:-:|:-:|
| Ver el servidor, sus canales, mensajes e historial | ✅ | ✅ | ✅ |
| Enviar mensajes y entrar a las salas de voz | ✅ | ✅ | ✅ |
| Abrir la configuración del servidor (`/ajustes`) | ✅ | ✅ | ❌ (vista 403) |
| Editar nombre, descripción y privacidad del servidor | ✅ | ✅ | ❌ |
| **Crear, editar y borrar canales** (CRUD de la Entrega 2) | ✅ | ✅ | ❌ |
| Cambiar el rol de otra persona (admin o miembro) | ✅ | ❌ | ❌ |
| Retirar a alguien del servidor | ✅ (a cualquiera menos al propietario) | ✅ (solo a miembros) | ❌ |
| Salir del servidor | ❌ (es el dueño) | ✅ | ✅ |
| Eliminar el servidor | ✅ \* | ❌ | ❌ |

\* La pantalla de eliminar todavía es una demostración (no borra nada). En Firestore, solo el propietario puede borrar el servidor.

### Dónde se aplican los permisos

1. **Reglas de Firestore (`firestore.rules`).** Son la frontera real: aunque alguien se salte la interfaz, Firestore rechaza la escritura. Se prueban en el emulador con `npm run test:reglas`.
2. **Servicios.** `channelService` revisa el rol antes de escribir (`exigirGestor`) y `src/lib/permisos.ts` copia la matriz de las reglas para no intentar escrituras que se van a rechazar.
3. **Interfaz.**
   - `RoleGuard` protege `/ajustes` y muestra la vista 403 «Acceso denegado».
   - `<Can roles={['propietario', 'admin']} serverId={...}>` muestra u oculta botones (por ejemplo, el engrane de configuración y el «+» para crear canales). Hace el papel de una directiva estructural como `*appHasRole`, para no repetir `if` de rol en cada componente.

**Ocultar el botón no basta.** Si una acción llega a Firestore y se rechaza, el servicio lanza un `ApiError` 403 y la interfaz muestra «No tienes permiso para hacer esto.». Como las listas se leen en vivo desde Firestore, la pantalla nunca muestra un cambio que no se guardó.

### Guardias de ruta

| Guardia | Qué hace |
|---|---|
| `ProtectedRoute` | Sin sesión manda a `/login` y recuerda la ruta pedida; después de entrar regresa a ella |
| `GuestRoute` | Con sesión no deja volver a `/login` ni a `/registro` |
| `MemberGuard` | Solo deja abrir un servidor si eres miembro |
| `RoleGuard` | Solo propietario y admin abren la configuración; los demás ven la vista 403 |

## Rutas

| Ruta | Pantallas del Figma | Guardia |
|---|---|---|
| `/` | 01 Landing | — |
| `/login` | 02–03 Inicio de sesión | GuestRoute |
| `/registro` | 04 Registro | GuestRoute |
| `/app` | 05 Inicio | ProtectedRoute |
| `/app/servidores` | 06 Tus servidores | ProtectedRoute |
| `/app/servidores/nuevo` | 07 Crear servidor, 09 Notificaciones | ProtectedRoute |
| `/app/unirse` | 08 Unirse con invitación | ProtectedRoute |
| `/app/s/:serverId/c/:channelId` | 10–11 Canal de texto · 12–16 Canal de voz | MemberGuard |
| `/app/s/:serverId/sesiones` | 17 Historial de sesiones | MemberGuard |
| `/app/s/:serverId/sesiones/:sessionId` | 18–20 Detalle de sesión | MemberGuard |
| `/app/s/:serverId/grabaciones` | 21 Grabaciones | MemberGuard |
| `/app/s/:serverId/ajustes`, `/canales`, `/miembros`, `/eliminar` | 24–27 Configuración | RoleGuard |
| `/app/buscar` | 22–23 Búsqueda | ProtectedRoute |
| `/app/perfil` | 28 Perfil | ProtectedRoute |
| cualquier otra | 29 Página no encontrada | — |

Usa siempre los helpers de `src/lib/routes.ts` (`rutas.canal(serverId, canalId)`, etc.) en lugar de escribir las rutas a mano.

**Para la demo de la pantalla 08:** al crear un servidor, su enlace de invitación se copia al portapapeles; pégalo en *Unirse* desde otra cuenta. La pantalla 11 (reconectando) aparece sola si se pierde la conexión con el servidor de Socket.io.

**Modo demo (solo en `npm run dev`):** el botón del matraz, abajo en la barra de servidores, permite simular el rol *miembro* para mostrar que `RoleGuard` bloquea la configuración y lanzar ejemplos de notificaciones. En la versión compilada no cambia el rol.

## Reparto de pantallas

Las 29 pantallas del Figma están construidas. Responsables:

| Responsable | Pantallas | Archivos |
|---|---|---|
| **Carlos** | ✅ 02–03 Login, ✅ 04 Registro, ✅ 18–20 Detalle de sesión, ✅ 22–23 Búsqueda, ✅ 28 Perfil y ✅ base del proyecto, rutas y guardias | `pages/auth/*`, `pages/history/DetalleSesion.tsx`, `pages/search/*`, `pages/account/*` |
| **Diego** | ✅ 01 Landing, ✅ 05 Inicio, ✅ 12–16 Canal de voz y grabación, ✅ 21 Grabaciones , 29 404 (base ✅) + kit de componentes y layout | `pages/public/*`, `pages/dashboard/*`, `pages/voice/*`, `pages/history/Grabaciones.tsx`, `components/ui/*`, `components/layout/*` |
| **Isaian** | ✅ 06 Tus servidores, ✅ 07–09 Crear servidor y toasts, ✅ 08 Unirse, ✅ 10–11 Canal de texto, ✅ 17 Historial, ✅ 24–27 Configuración | `pages/servers/*`, `pages/channels/CanalTexto.tsx`, `pages/history/Sesiones.tsx`, `pages/settings/*` |

## Reglas del equipo

1. **Las pantallas no llaman a Firebase ni a ninguna API.** Los datos salen de `services/`. Si necesitas un dato nuevo, expónlo desde un servicio sin cambiar la firma de los que ya existen.
2. **Confirmaciones y avisos.** Las confirmaciones usan `useUiStore().confirm()` y las notificaciones `notify()`.
3. **Usa los tokens del Figma.** Clases como `bg-panel`, `bg-raised`, `border-line`, `text-muted`, `bg-primary`, `text-voice` o `text-recording`, y la escala tipográfica `text-title`, `text-heading`, `text-body`, `text-small` y `text-caption`. Están definidos en `src/index.css`. Evita poner colores hex sueltos.
4. **Reutiliza los componentes base** (`Button`, `Field`, `Modal`, `Avatar`, `Badge`, `Switch`, `Checkbox`, `Dropdown`, `Highlight`) antes de crear otros nuevos.
5. **TypeScript estricto.** Antes de abrir un PR, `npm run build` y `npm run lint` deben pasar sin errores.

## Flujo de trabajo con Git

- `main`: solo lo que se entrega. No se sube nada directo; todo entra por Pull Request.
- `feature/<tarea>`: una rama por tarea, por ejemplo `feature/tw19-grabacion` o `feature/entrega-5`.

```bash
git checkout main && git pull
git checkout -b feature/mi-tarea
# ...trabajo...
git add . && git commit -m "Canal de texto: lista de mensajes y caja de escritura"
git push -u origin feature/mi-tarea
# Abre un Pull Request hacia main y pide revisión a otro integrante
```

Cada integrante toma las capturas de sus pantallas y escribe un párrafo por cada una para el documento de la entrega.
