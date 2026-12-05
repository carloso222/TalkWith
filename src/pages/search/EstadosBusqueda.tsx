import { Search, SearchX } from 'lucide-react'
import Button from '../../components/ui/Button'

const SUGERENCIAS = ['permisos del micrófono', 'rúbrica', 'portafolio', 'heurísticas']

/** Pantalla de búsqueda sin consulta: sugerencias para empezar. */
export function EstadoInicial({ onElegir }: { onElegir: (s: string) => void }) {
  return (
    <div className="flex flex-col gap-3 px-2 py-6">
      <p className="text-caption font-medium tracking-wide text-muted uppercase">Prueba con</p>
      <div className="flex flex-wrap gap-2">
        {SUGERENCIAS.map((s) => (
          <button key={s} onClick={() => onElegir(s)} className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1.5 text-small hover:bg-raised/70">
            <Search className="size-3.5 text-muted" /> {s}
          </button>
        ))}
      </div>
      <p className="pt-4 text-small text-muted">La búsqueda incluye mensajes de los canales de texto y frases dichas en las llamadas transcritas.</p>
    </div>
  )
}

/** Figma 23 · Sin resultados. */
export function SinResultados({ consulta, hayFiltros, onQuitarFiltros }: { consulta: string; hayFiltros: boolean; onQuitarFiltros: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center" role="status">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-raised">
        <SearchX className="size-7 text-muted" />
      </span>
      <h2 className="text-subtitle font-semibold">{hayFiltros ? 'No encontramos resultados con esos filtros' : `No encontramos «${consulta}»`}</h2>
      <p className="max-w-sm text-small text-muted">
        {hayFiltros ? 'Intenta quitar algún filtro o buscar con otras palabras.' : 'Revisa la ortografía o prueba con palabras más generales.'}
      </p>
      {hayFiltros && (
        <Button variant="secundario" size="sm" onClick={onQuitarFiltros}>
          Quitar filtros
        </Button>
      )}
    </div>
  )
}
