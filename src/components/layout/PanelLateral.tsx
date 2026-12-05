import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { cn } from '../../lib/cn'
import { useMenuMovilStore } from '../../store/menuMovilStore'
import { ID_BOTON_MENU, ID_PANEL_LATERAL } from './BotonMenu'

/**
 * Contenedor de la barra de servidores y la columna de canales.
 * Desde md es una columna fija; por debajo se vuelve un drawer que se abre con <BotonMenu />,
 * se cierra con Escape, al tocar el fondo o al cambiar de ruta, y devuelve el foco al botón.
 */
export default function PanelLateral({ children }: { children: ReactNode }) {
  const abierto = useMenuMovilStore((s) => s.abierto)
  const cerrar = useMenuMovilStore((s) => s.cerrar)
  const { pathname } = useLocation()
  const panel = useRef<HTMLDivElement>(null)
  const estabaAbierto = useRef(false)

  // al navegar se cierra
  useEffect(() => { cerrar() }, [pathname, cerrar])

  // foco dentro del panel al abrir; al cerrar vuelve al botón
  useEffect(() => {
    if (abierto) panel.current?.focus()
    else if (estabaAbierto.current) document.getElementById(ID_BOTON_MENU)?.focus()
    estabaAbierto.current = abierto
  }, [abierto])

  useEffect(() => {
    if (!abierto) return
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [abierto, cerrar])

  return (
    <>
      <div data-testid="fondo-menu" aria-hidden onClick={cerrar} className={cn('fixed inset-0 z-30 bg-base/70 md:hidden', !abierto && 'hidden')} />
      <div
        id={ID_PANEL_LATERAL}
        ref={panel}
        tabIndex={-1}
        data-abierto={abierto}
        className={cn(
          'flex shrink-0 focus:outline-none max-md:fixed max-md:inset-y-0 max-md:max-w-[calc(100vw-2.5rem)] max-md:left-0 max-md:z-40 max-md:shadow-high max-md:transition-transform',
          !abierto && 'max-md:invisible max-md:-translate-x-full',
        )}
      >
        {children}
      </div>
    </>
  )
}
