import { Menu } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useMenuMovilStore } from '../../store/menuMovilStore'

export const ID_BOTON_MENU = 'boton-menu-movil'
export const ID_PANEL_LATERAL = 'panel-lateral'

/** Botón de menú de los encabezados: solo se ve por debajo de md y abre el panel lateral. */
export default function BotonMenu({ className }: { className?: string }) {
  const abierto = useMenuMovilStore((s) => s.abierto)
  const alternar = useMenuMovilStore((s) => s.alternar)
  return (
    <button
      id={ID_BOTON_MENU}
      type="button"
      onClick={alternar}
      aria-expanded={abierto}
      aria-controls={ID_PANEL_LATERAL}
      aria-label="Abrir menú de navegación"
      className={cn('-ml-2 shrink-0 rounded-lg p-2 text-muted hover:bg-raised hover:text-fg md:hidden', className)}
    >
      <Menu className="size-5" />
    </button>
  )
}
