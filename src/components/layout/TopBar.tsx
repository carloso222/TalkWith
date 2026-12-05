import { Search } from 'lucide-react'
import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useHotkey } from '../../hooks/useHotkey'
import { rutas } from '../../lib/routes'
import BotonMenu from './BotonMenu'

/** Barra superior con migas y buscador global (Ctrl K). */
export default function TopBar({ seccion, detalle }: { seccion: string; detalle?: string }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const abrirBusqueda = useCallback(() => navigate(rutas.buscar()), [navigate])
  useHotkey('k', abrirBusqueda, { ctrl: true })

  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line px-4 md:gap-4 md:px-6">
      <BotonMenu />
      <p className="flex min-w-0 flex-1 items-baseline gap-2 truncate">
        <span className="text-subtitle font-semibold">{seccion}</span>
        {detalle && <span className="text-small text-muted">{detalle}</span>}
      </p>
      {pathname !== rutas.buscar() && (
        <button onClick={abrirBusqueda} aria-label="Buscar mensajes y transcripciones" className="flex size-9 shrink-0 items-center justify-center gap-2 rounded-[10px] border border-line bg-panel text-small text-muted md:h-9 md:w-[340px] md:max-w-[45%] md:justify-start md:px-3 hover:border-muted/50">
          <Search className="size-4 shrink-0" />
          <span className="hidden flex-1 truncate text-left md:block">Buscar mensajes y transcripciones</span>
          <kbd className="hidden rounded-md bg-raised md:block px-1.5 py-0.5 text-caption">Ctrl K</kbd>
        </button>
      )}
    </div>
  )
}
