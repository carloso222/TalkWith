import { AlertTriangle } from 'lucide-react'
import Button from './Button'

/** Aviso de que una pantalla no pudo cargar sus datos, con botón para reintentar. */
export default function ErrorCarga({ titulo, mensaje, onReintentar }: { titulo: string; mensaje: string; onReintentar: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <AlertTriangle className="size-7 text-recording-fg" />
      <p className="font-medium">{titulo}</p>
      <p className="text-small text-muted">{mensaje}</p>
      <Button variant="secundario" size="sm" onClick={onReintentar}>Reintentar</Button>
    </div>
  )
}
