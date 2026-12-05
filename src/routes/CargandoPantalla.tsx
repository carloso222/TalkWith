/** Aviso accesible mientras se descarga el código de una pantalla. */
export default function CargandoPantalla() {
  return (
    <div role="status" className="flex min-h-full items-center justify-center p-12 text-small text-muted">
      Cargando pantalla…
    </div>
  )
}
