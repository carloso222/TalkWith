import { createBrowserRouter, RouterProvider } from 'react-router'
import EnlaceInvitacion from './EnlaceInvitacion'
import GuestRoute from '../guards/GuestRoute'
import MemberGuard from '../guards/MemberGuard'
import ProtectedRoute from '../guards/ProtectedRoute'
import RoleGuard from '../guards/RoleGuard'
import Login from '../pages/auth/Login'
import Landing from '../pages/public/Landing'
import { perezosa } from './rutasPerezosas'

// Todas las pantallas menos Landing y Login se descargan bajo demanda.
const AppLayout = perezosa(() => import('../components/layout/AppLayout'))
const Perfil = perezosa(() => import('../pages/account/Perfil'))
const Registro = perezosa(() => import('../pages/auth/Registro'))
const Canal = perezosa(() => import('../pages/channels/Canal'))
const Dashboard = perezosa(() => import('../pages/dashboard/Dashboard'))
const DetalleSesion = perezosa(() => import('../pages/history/DetalleSesion'))
const Grabaciones = perezosa(() => import('../pages/history/Grabaciones'))
const Sesiones = perezosa(() => import('../pages/history/Sesiones'))
const NotFound = perezosa(() => import('../pages/public/NotFound'))
const Busqueda = perezosa(() => import('../pages/search/Busqueda'))
const CrearServidor = perezosa(() => import('../pages/servers/CrearServidor'))
const Servidores = perezosa(() => import('../pages/servers/Servidores'))
const Unirse = perezosa(() => import('../pages/servers/Unirse'))
const Configuracion = perezosa(() => import('../pages/settings/Configuracion'))

/**
 * Mapa de rutas ↔ pantallas del Figma (01–29).
 *
 *  Pública ............ /                         01 Landing
 *  GuestRoute ......... /login                    02–03 Inicio de sesión
 *                       /registro                 04 Registro
 *  ProtectedRoute ..... /app                      05 Inicio
 *                       /app/servidores           06 Tus servidores
 *                       /app/servidores/nuevo     07, 09 Crear servidor + toasts
 *                       /app/unirse(/:codigo)     08 Unirse con invitación
 *  Pública ............ /i/:codigo                enlace de invitación → /app/unirse/:codigo
 *                       /app/buscar               22–23 Búsqueda
 *                       /app/perfil               28 Perfil
 *  + MemberGuard ...... /app/s/:id/c/:canal       10–11 Texto · 12–16 Voz
 *                       /app/s/:id/sesiones       17 Historial
 *                       /app/s/:id/sesiones/:s    18–20 Detalle de sesión
 *                       /app/s/:id/grabaciones    21 Grabaciones
 *  + RoleGuard ........ /app/s/:id/ajustes/...    24–27 Configuración (pantalla completa)
 *  Cualquier otra ..... *                         29 No encontrada
 */
const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/i/:codigo', element: <EnlaceInvitacion /> },
  {
    element: <GuestRoute />,
    children: [
      { path: '/login', element: <Login /> },
      { path: '/registro', element: Registro() },
    ],
  },
  {
    path: '/app',
    element: <ProtectedRoute />,
    children: [
      {
        element: AppLayout(),
        children: [
          { index: true, element: Dashboard() },
          { path: 'servidores', element: Servidores() },
          { path: 'servidores/nuevo', element: CrearServidor() },
          { path: 'unirse', element: Unirse() },
          { path: 'unirse/:codigo', element: Unirse() },
          { path: 'buscar', element: Busqueda() },
          { path: 'perfil', element: Perfil() },
          {
            path: 's/:serverId',
            element: <MemberGuard />,
            children: [
              { path: 'c/:channelId', element: Canal() },
              { path: 'sesiones', element: Sesiones() },
              { path: 'sesiones/:sessionId', element: DetalleSesion() },
              { path: 'grabaciones', element: Grabaciones() },
            ],
          },
        ],
      },
      {
        // La configuración ocupa toda la pantalla (Figma 24–27), sin barra de servidores.
        path: 's/:serverId/ajustes',
        element: <MemberGuard />,
        children: [
          {
            element: <RoleGuard roles={['propietario', 'admin']} />,
            children: [
              { index: true, element: Configuracion({ seccion: 'general' }) },
              { path: 'canales', element: Configuracion({ seccion: 'canales' }) },
              { path: 'miembros', element: Configuracion({ seccion: 'miembros' }) },
              { path: 'eliminar', element: Configuracion({ seccion: 'eliminar' }) },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: NotFound() },
])

export default function AppRouter() {
  return <RouterProvider router={router} />
}
