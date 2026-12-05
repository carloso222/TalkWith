import { ArrowRight, AudioLines, MessageSquare } from 'lucide-react'
import Avatar from '../../components/ui/Avatar'
import Highlight from '../../components/ui/Highlight'
import { cn } from '../../lib/cn'
import { userService } from '../../services'
import type { ResultadoBusqueda } from '../../types'

/** Tarjeta de un resultado de la búsqueda global (mensaje o transcripción). */
export default function Resultado({ r, consulta, activo, onHover, onAbrir }: { r: ResultadoBusqueda; consulta: string; activo: boolean; onHover: () => void; onAbrir: () => void }) {
  const autor = userService.find(r.autorUid)
  const esVoz = r.tipo === 'transcripcion'
  return (
    <li>
      <div
        onMouseEnter={onHover}
        onClick={onAbrir}
        className={cn('group flex cursor-pointer flex-col gap-2.5 rounded-xl border p-4 transition-colors', activo ? 'border-primary/50 bg-raised/60' : 'border-transparent hover:bg-raised/40')}
      >
        <div className="flex items-center gap-2 text-caption text-muted">
          <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium', esVoz ? 'bg-voice/15 text-voice' : 'bg-primary/15 text-accent')}>
            {esVoz ? <AudioLines className="size-3" /> : <MessageSquare className="size-3" />}
            {esVoz ? 'Transcripción' : 'Mensaje'}
          </span>
          <span>{r.servidorNombre}</span>
          <span aria-hidden>·</span>
          <span className="text-fg/80">{r.ubicacion}</span>
          <span className="ml-auto">{r.cuando}</span>
        </div>
        <div className="flex gap-3">
          <Avatar uid={r.autorUid} size="sm" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-small font-medium">{autor?.nombre}</span>
            <p className="text-body text-fg/90">
              <Highlight texto={r.fragmento} consulta={consulta} />
            </p>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onAbrir()
            }}
            className={cn('flex h-8 items-center gap-1.5 self-center rounded-lg border border-line px-3 text-caption whitespace-nowrap transition-opacity hover:bg-raised', activo ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-100')}
          >
            Abrir en contexto <ArrowRight className="size-3.5" />
          </button>
        </div>
      </div>
    </li>
  )
}
