import { ChevronDown, Hash, Headphones, History, Lock, MicOff, Plus, Settings, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import Can from '../../guards/Can'
import { useLlamadasServidor } from '../../hooks/useLlamadasServidor'
import { cn } from '../../lib/cn'
import { rutas } from '../../lib/routes'
import { channelService, serverService, userService } from '../../services'
import { useDatosStore } from '../../store/datosStore'
import Avatar from '../ui/Avatar'
import InvitarModal from './InvitarModal'
import UserPanel from './UserPanel'

/** Columna de canales de 260 px (Figma: "Columna de canales"). */
export default function ChannelSidebar({ serverId }: { serverId: string }) {
  // se vuelve a pintar con cada cambio de la caché (canales y nombre que llegan en vivo de Firestore)
  useDatosStore((s) => s.version)
  const servidor = serverService.find(serverId)
  const canales = channelService.listByServer(serverId)
  const texto = canales.filter((c) => c.tipo === 'texto')
  const voz = canales.filter((c) => c.tipo === 'voz')
  // quien esta en cada canal de voz, en tiempo real
  const llamadas = useLlamadasServidor(serverId)

  // Secciones abiertas/cerradas (solo en memoria).
  const [abiertas, setAbiertas] = useState({ texto: true, voz: true })
  const alternar = (k: 'texto' | 'voz') => setAbiertas((a) => ({ ...a, [k]: !a[k] }))
  // Canales cuyas menciones ya se leyeron: arranca con lo que diga el servicio.
  const [vistos, setVistos] = useState<string[]>(() => channelService.readIds())
  const [invitando, setInvitando] = useState(false)
  const marcarVisto = (id: string) => setVistos((v) => (v.includes(id) ? v : [...v, id]))

  return (
    <aside className="flex w-[260px] min-w-0 shrink md:shrink-0 flex-col bg-panel">
      <header className="flex h-14 items-center justify-between border-b border-line px-4">
        <h2 className="truncate text-subtitle font-semibold">{servidor?.nombre}</h2>
        <div className="flex items-center gap-0.5 text-muted">
          <button className="rounded-lg p-1.5 hover:bg-raised hover:text-fg" aria-label="Opciones del servidor"><ChevronDown className="size-[18px]" /></button>
          <Can roles={['propietario', 'admin']} serverId={serverId}>
            <button onClick={() => setInvitando(true)} className="rounded-lg p-1.5 hover:bg-raised hover:text-fg" aria-label="Invitar personas" title="Invitar personas"><UserPlus className="size-[18px]" /></button>
            <Link to={rutas.ajustes(serverId)} className="rounded-lg p-1.5 hover:bg-raised hover:text-fg" aria-label="Configuración del servidor"><Settings className="size-[18px]" /></Link>
          </Can>
        </div>
      </header>
      {/* key por servidor: al cambiar de servidor no se ve el enlace del anterior */}
      <InvitarModal key={serverId} servidorId={serverId} open={invitando} onClose={() => setInvitando(false)} />

      <div className="flex-1 overflow-y-auto px-2 py-4">
        {/* historial de este servidor (tambien queda activo dentro del detalle de una sesion) */}
        <NavLink to={rutas.sesiones(serverId)} className={({ isActive }) => cn('flex h-9 items-center gap-2 rounded-lg px-2 text-body text-muted hover:bg-raised hover:text-fg', isActive && 'bg-raised font-medium text-fg')}>
          <History className="size-[18px] shrink-0" />
          <span className="truncate">Historial de sesiones</span>
        </NavLink>

        <div className="h-4" />
        <Categoria titulo="Canales de texto" serverId={serverId} abierta={abiertas.texto} onToggle={() => alternar('texto')} />
        {abiertas.texto && texto.map((c) => {
          const menciones = vistos.includes(c.canalId) ? 0 : channelService.mentions(c.canalId)
          return (
            <NavLink key={c.canalId} to={rutas.canal(serverId, c.canalId)} onClick={() => marcarVisto(c.canalId)} className={({ isActive }) => cn('flex h-9 items-center gap-2 rounded-lg px-2 text-body text-muted hover:bg-raised hover:text-fg', isActive && 'bg-raised font-medium text-fg')}>
              <Hash className="size-[18px] shrink-0" />
              <span className="flex-1 truncate">{c.nombre}</span>
              {c.privado && <Lock className="size-3.5" />}
              {menciones > 0 && <span className="flex size-[18px] items-center justify-center rounded-full bg-recording text-caption font-semibold text-white">{menciones}</span>}
            </NavLink>
          )
        })}

        <div className="h-4" />
        <Categoria titulo="Canales de voz" serverId={serverId} abierta={abiertas.voz} onToggle={() => alternar('voz')} />
        {abiertas.voz && voz.map((c) => (
          <div key={c.canalId}>
            <NavLink to={rutas.canal(serverId, c.canalId)} className={({ isActive }) => cn('flex h-9 items-center gap-2 rounded-lg px-2 text-body text-muted hover:bg-raised hover:text-fg', isActive && 'bg-raised font-medium text-fg')}>
              <Headphones className="size-[18px] shrink-0" />
              <span className="truncate">{c.nombre}</span>
            </NavLink>
            {(llamadas[c.canalId] ?? []).map((p) => (
              <div key={p.uid} className={cn('flex h-[30px] items-center gap-2 pr-2 pl-[34px] text-small text-muted', p.reconectando && 'opacity-50')}>
                <Avatar uid={p.uid} size="xs" />
                <span className="flex-1 truncate">{userService.find(p.uid)?.nombre}</span>
                {p.silenciado && <MicOff className="size-3.5 text-recording-fg" aria-label="Silenciado" />}
              </div>
            ))}
          </div>
        ))}
      </div>

      <UserPanel />
    </aside>
  )
}

function Categoria({ titulo, serverId, abierta, onToggle }: { titulo: string; serverId: string; abierta: boolean; onToggle: () => void }) {
  return (
    <div className="flex h-7 items-center justify-between px-1.5 text-caption font-medium text-muted">
      <button onClick={onToggle} aria-expanded={abierta} className="flex items-center gap-1 rounded hover:text-fg">
        <ChevronDown className={cn('size-3.5 transition-transform', !abierta && '-rotate-90')} />
        {titulo}
      </button>
      <Can roles={['propietario', 'admin']} serverId={serverId}>
        <Link to={rutas.ajustes(serverId, 'canales')} className="rounded p-1 hover:bg-raised hover:text-fg" aria-label={`Crear canal en ${titulo}`}><Plus className="size-4" /></Link>
      </Can>
    </div>
  )
}