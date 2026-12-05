import { Calendar, CornerDownLeft, Hash, Loader2, Search, Server, User, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import Button from '../../components/ui/Button'
import Dropdown from '../../components/ui/Dropdown'
import { useDebounce } from '../../hooks/useDebounce'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useService } from '../../hooks/useService'
import { cn } from '../../lib/cn'
import { rutas } from '../../lib/routes'
import { searchService, userService } from '../../services'
import type { ResultadoBusqueda } from '../../types'
import { EstadoInicial, SinResultados } from './EstadosBusqueda'
import Resultado from './Resultado'

type Tipo = 'todo' | ResultadoBusqueda['tipo']
type Fecha = 'hoy' | 'semana'

// la búsqueda trae hasta 50 resultados; se pintan de 20 en 20 para no montar toda la lista de golpe
const POR_PAGINA = 20
const DEBOUNCE_MS = 300

const FECHAS: { valor: Fecha; label: string }[] = [
  { valor: 'hoy', label: 'Hoy' },
  { valor: 'semana', label: 'Últimos 7 días' },
]

const SEMANA_MS = 7 * 24 * 3_600_000
const esDeHoy = (r: ResultadoBusqueda) => r.cuando.startsWith('Hoy')
const esDeLaSemana = (r: ResultadoBusqueda) => esDeHoy(r) || (r.fechaMs ?? 0) >= Date.now() - SEMANA_MS

/**
 * Figma 22 · Búsqueda global y 23 · Sin resultados. Responsable: Carlos.
 * Busca en mensajes y transcripciones de Firestore (TW 11), solo en los servidores del usuario. La consulta vive en
 * la URL (?q=) para poder compartirla; se actualiza con debounce.
 */
export default function Busqueda() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [texto, setTexto] = useState(params.get('q') ?? '')
  const consulta = useDebounce(texto.trim(), DEBOUNCE_MS)
  useDocumentTitle(consulta ? `Buscar «${consulta}»` : 'Búsqueda')

  const [tipo, setTipo] = useState<Tipo>('todo')
  const [canal, setCanal] = useState<string | null>(null)
  const [persona, setPersona] = useState<string | null>(null)
  const [fecha, setFecha] = useState<Fecha | null>(null)
  const [seleccion, setSeleccion] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  // Mantiene ?q= sincronizado con lo que se escribe.
  useEffect(() => {
    setParams(consulta ? { q: consulta } : {}, { replace: true })
  }, [consulta, setParams])

  const { data, loading } = useService(() => (consulta ? searchService.search(consulta) : Promise.resolve([])), [consulta])
  const todos = useMemo(() => data ?? [], [data])
  // Opciones de filtro a partir de los resultados de esta búsqueda.
  const opcionesCanal = useMemo(() => [...new Set(todos.map((r) => r.ubicacion))].map((u) => ({ valor: u, label: u })), [todos])
  const opcionesPersona = useMemo(
    () => [...new Set(todos.map((r) => r.autorUid))].map((uid) => ({ valor: uid, label: userService.find(uid)?.nombre ?? uid })),
    [todos],
  )

  const filtrados = useMemo(
    () =>
      todos.filter(
        (r) =>
          (!canal || r.ubicacion === canal) &&
          (!persona || r.autorUid === persona) &&
          (!fecha || (fecha === 'hoy' ? esDeHoy(r) : esDeLaSemana(r))),
      ),
    [todos, canal, persona, fecha],
  )
  const coincidencias = tipo === 'todo' ? filtrados : filtrados.filter((r) => r.tipo === tipo)
  // al cambiar la consulta o los filtros se vuelve a la primera tanda
  const claveVista = [consulta, tipo, canal, persona, fecha].join('|')
  const [ampliado, setAmpliado] = useState({ clave: '', cantidad: POR_PAGINA })
  const cantidad = ampliado.clave === claveVista ? ampliado.cantidad : POR_PAGINA
  const visibles = coincidencias.slice(0, cantidad)
  const conteo = {
    todo: filtrados.length,
    mensaje: filtrados.filter((r) => r.tipo === 'mensaje').length,
    transcripcion: filtrados.filter((r) => r.tipo === 'transcripcion').length,
  }
  const hayFiltros = Boolean(canal || persona || fecha || tipo !== 'todo')
  const indice = Math.min(seleccion, Math.max(0, visibles.length - 1))

  const quitarFiltros = () => {
    setTipo('todo')
    setCanal(null)
    setPersona(null)
    setFecha(null)
  }

  const abrir = (r: ResultadoBusqueda) => navigate(`${r.ruta}?q=${encodeURIComponent(consulta)}`)

  // Regresa a la vista anterior; si se abrió directo, al inicio.
  const cerrar = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(rutas.inicio))

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSeleccion(Math.min(indice + 1, visibles.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSeleccion(Math.max(indice - 1, 0))
    } else if (e.key === 'Enter' && visibles[indice]) {
      abrir(visibles[indice])
    } else if (e.key === 'Escape') {
      cerrar()
    }
  }

  return (
    <div className="flex min-h-full justify-center px-3 py-4 md:px-6 md:py-8">
      <div className="flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-high">
        {/* Campo de búsqueda */}
        <div className="flex items-center gap-3 border-b border-line px-5 py-4 focus-within:border-primary">
          {loading && consulta ? <Loader2 className="size-5 shrink-0 animate-spin text-muted" /> : <Search className="size-5 shrink-0 text-muted" />}
          <input
            ref={input}
            autoFocus
            onKeyDown={onKeyDown}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value)
              setSeleccion(0)
            }}
            placeholder="Buscar mensajes y transcripciones"
            aria-label="Buscar mensajes y transcripciones"
            className="min-w-0 flex-1 bg-transparent text-heading placeholder:text-muted focus:outline-none"
          />
          {texto && (
            <button onClick={() => { setTexto(''); input.current?.focus() }} className="rounded-md p-1 text-muted hover:bg-raised hover:text-fg" aria-label="Borrar búsqueda">
              <X className="size-4" />
            </button>
          )}
          <button onClick={cerrar} className="rounded-md bg-raised px-2 py-1 text-caption text-muted hover:text-fg">Esc</button>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/50 bg-primary/10 px-3 text-small">
            <Server className="size-3.5" /> Servidor: Estudio de Diseño
          </span>
          <Dropdown etiqueta="Canal" icono={<Hash className="size-3.5" />} valor={canal} opciones={opcionesCanal} onChange={setCanal} />
          <Dropdown etiqueta="Participante" icono={<User className="size-3.5" />} valor={persona} opciones={opcionesPersona} onChange={setPersona} />
          <Dropdown etiqueta="Fecha" icono={<Calendar className="size-3.5" />} valor={fecha} opciones={FECHAS} onChange={setFecha} />
        </div>

        {/* Pestañas por tipo */}
        {consulta && (
          <div role="tablist" className="flex flex-wrap items-center gap-1 px-5 pt-3">
            {(
              [
                ['todo', 'Todo'],
                ['mensaje', 'Mensajes'],
                ['transcripcion', 'Transcripciones'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tipo === id}
                onClick={() => setTipo(id)}
                className={cn('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-small', tipo === id ? 'bg-raised text-fg' : 'text-muted hover:text-fg')}
              >
                {label}
                <span className="text-caption text-muted">{conteo[id]}</span>
              </button>
            ))}
            {hayFiltros && (
              <button onClick={quitarFiltros} className="ml-auto text-caption text-accent hover:underline">
                Quitar filtros
              </button>
            )}
            <span className={cn('whitespace-nowrap text-caption text-muted', !hayFiltros && 'ml-auto')}>
              {hayFiltros && <span aria-hidden className="mx-2">·</span>}
              {coincidencias.length} {coincidencias.length === 1 ? 'resultado' : 'resultados'} · Ordenado por relevancia
            </span>
          </div>
        )}

        {/* Contenido */}
        <div className="flex-1 px-3 py-3">
          {!consulta ? (
            <EstadoInicial onElegir={(s) => setTexto(s)} />
          ) : loading ? null : visibles.length === 0 ? (
            <SinResultados consulta={consulta} hayFiltros={hayFiltros} onQuitarFiltros={quitarFiltros} />
          ) : (
            <ul className="flex flex-col gap-1.5" aria-label="Resultados">
              {visibles.map((r, i) => (
                <Resultado key={r.resultadoId} r={r} consulta={consulta} activo={i === indice} onHover={() => setSeleccion(i)} onAbrir={() => abrir(r)} />
              ))}
            </ul>
          )}
          {!loading && coincidencias.length > visibles.length && (
            <div className="flex justify-center pt-3">
              <Button variant="secundario" size="sm" onClick={() => setAmpliado({ clave: claveVista, cantidad: cantidad + POR_PAGINA })}>
                Mostrar más ({coincidencias.length - visibles.length})
              </Button>
            </div>
          )}
        </div>

        <footer className="flex items-center gap-4 border-t border-line px-5 py-3 text-caption text-muted">
          <span className="flex items-center gap-1.5"><kbd className="rounded bg-raised px-1.5">↑</kbd><kbd className="rounded bg-raised px-1.5">↓</kbd> navegar</span>
          <span className="flex items-center gap-1.5"><kbd className="flex items-center rounded bg-raised px-1.5 py-0.5"><CornerDownLeft className="size-3" /></kbd> abrir en contexto</span>
          <span className="flex items-center gap-1.5"><kbd className="rounded bg-raised px-1.5">Esc</kbd> cerrar</span>
        </footer>
      </div>
    </div>
  )
}
