import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'
import CargandoPantalla from './CargandoPantalla'

/**
 * Carga diferida de una pantalla: el código se descarga la primera vez que se visita la ruta.
 * Devuelve una función que crea el elemento ya envuelto en Suspense.
 */
export function perezosa<P extends object>(cargar: () => Promise<{ default: ComponentType<P> }>): (props?: P) => ReactElement {
  const Pantalla = lazy(cargar)
  return (props) => (
    <Suspense fallback={<CargandoPantalla />}>
      <Pantalla {...(props as P)} />
    </Suspense>
  )
}
