import { useEffect, useState } from 'react'
import { mensajeErrorSocket, obtenerSocket } from '../lib/socket'
import { horaCorta } from '../lib/time'
import { messageService } from '../services'
import { detalleAdjunto, errorAdjunto, subirAdjunto, urlAdjunto } from '../services/adjuntos'
import { mensajeDeError } from '../services/errores'
import { desdeSocket, ordenarMensajes, type BorradoSocket, type EdicionSocket, type MensajeSocket } from '../services/mensajes'
import { useUiStore } from '../store/uiStore'
import type { Mensaje } from '../types'

export type EstadoCanal = 'conectando' | 'conectado' | 'reconectando' | 'error'

/** Mensaje en pantalla; `enviando` = todavia no lo confirma el servidor. */
export type MensajeVista = Mensaje & { enviando?: boolean }

interface Respuesta<T = MensajeSocket> {
  ok: boolean
  error?: string
  mensaje?: T
}

// textos para los errores al mandar, editar o borrar un mensaje
function errorDeMensaje(codigo?: string): string {
  if (codigo === 'muy-rapido') return 'Vas muy rápido. Espera unos segundos.'
  if (codigo === 'mensaje-invalido') return 'El mensaje está vacío o es demasiado largo.'
  if (codigo === 'no-existe') return 'Ese mensaje ya no existe.'
  if (['sin-adjunto', 'sin-archivo', 'muy-grande', 'sin-almacenamiento'].includes(codigo ?? '')) return errorAdjunto(codigo)
  return mensajeErrorSocket(codigo)
}

// junta dos listas sin repetir mensajes
function juntar(a: Mensaje[], b: Mensaje[]): Mensaje[] {
  const porId = new Map<string, Mensaje>()
  for (const m of [...a, ...b]) porId.set(m.mensajeId, m)
  return ordenarMensajes([...porId.values()])
}

/**
 * Al reconectar se pudieron perder ediciones y borrados: manda el historial recién leído,
 * y de lo que ya teníamos solo se queda lo que llegó por socket después de esa lectura.
 */
export function reemplazarHistorial(actuales: Mensaje[], historial: Mensaje[]): Mensaje[] {
  const ultimo = Math.max(0, ...historial.map((m) => m.creadoMs ?? 0))
  return juntar(
    actuales.filter((m) => (m.creadoMs ?? 0) > ultimo),
    historial,
  )
}

/** Aplica una edición que llegó por socket (o como respuesta a la mía). */
export function aplicarEdicion(mensajes: Mensaje[], e: EdicionSocket): Mensaje[] {
  return mensajes.map((m) => (m.mensajeId === e.mensajeId ? { ...m, contenido: e.contenido, editadoMs: e.editadoMs } : m))
}

/**
 * Chat de un canal de texto (TW 09): carga el historial de firestore,
 * recibe los mensajes nuevos por socket.io y manda los mios.
 */
export function useCanalTexto(servidorId: string, canalId: string, miUid: string) {
  const notify = useUiStore((s) => s.notify)
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [pendientes, setPendientes] = useState<MensajeVista[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState('')
  const [estado, setEstado] = useState<EstadoCanal>('conectando')
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  // historial guardado
  useEffect(() => {
    let activo = true
    messageService
      .getByChannel(servidorId, canalId)
      .then((lista) => activo && setMensajes((actuales) => juntar(actuales, lista)))
      .catch((e) => activo && setErrorCarga(mensajeDeError(e)))
      .finally(() => activo && setCargando(false))
    return () => {
      activo = false
    }
  }, [servidorId, canalId])

  // mensajes en vivo
  useEffect(() => {
    const socket = obtenerSocket()
    let activo = true
    let primeraVez = true

    const entrar = () => {
      socket.emit('canal:entrar', { servidorId, canalId }, (r: Respuesta) => {
        if (!activo) return
        if (!r?.ok) {
          setEstado('error')
          setError(mensajeErrorSocket(r?.error))
          return
        }
        setEstado('conectado')
        setError('')
        // si se cayo la conexion pudimos perder mensajes, los volvemos a pedir
        if (!primeraVez) {
          messageService
            .getByChannel(servidorId, canalId)
            .then((lista) => activo && setMensajes((actuales) => reemplazarHistorial(actuales, lista)))
            .catch(() => {})
        }
        primeraVez = false
      })
    }

    const alDesconectar = () => setEstado('reconectando')

    const alFallar = (err: Error) => {
      if (socket.active) {
        setEstado('reconectando')
      } else {
        setEstado('error')
        setError(mensajeErrorSocket(err.message))
      }
    }

    const esDeEsteCanal = (m: { servidorId: string; canalId: string }) => m.servidorId === servidorId && m.canalId === canalId

    const alLlegar = (m: MensajeSocket) => {
      if (esDeEsteCanal(m)) setMensajes((actuales) => juntar(actuales, [desdeSocket(m)]))
    }

    const alEditarse = (e: EdicionSocket) => {
      if (esDeEsteCanal(e)) setMensajes((actuales) => aplicarEdicion(actuales, e))
    }

    const alBorrarse = (b: BorradoSocket) => {
      if (esDeEsteCanal(b)) setMensajes((actuales) => actuales.filter((m) => m.mensajeId !== b.mensajeId))
    }

    socket.on('connect', entrar)
    socket.on('disconnect', alDesconectar)
    socket.on('connect_error', alFallar)
    socket.on('mensaje:nuevo', alLlegar)
    socket.on('mensaje:editado', alEditarse)
    socket.on('mensaje:borrado', alBorrarse)
    if (socket.connected) entrar()

    return () => {
      activo = false
      socket.off('connect', entrar)
      socket.off('disconnect', alDesconectar)
      socket.off('connect_error', alFallar)
      socket.off('mensaje:nuevo', alLlegar)
      socket.off('mensaje:editado', alEditarse)
      socket.off('mensaje:borrado', alBorrarse)
      if (socket.connected) socket.emit('canal:salir')
    }
  }, [servidorId, canalId, intento])

  /** Manda un mensaje, con un archivo opcional. Si no hay conexion, socket.io lo guarda y lo manda al reconectar. */
  const enviar = (contenido: string, archivo?: File) => {
    const limpio = contenido.trim()
    if (!limpio && !archivo) return
    const id = `pendiente-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const ahora = new Date()
    // mientras se sube, el adjunto se ve en el mensaje pendiente
    const adjunto = archivo ? { tipo: 'archivo' as const, titulo: archivo.name, detalle: `Subiendo… ${detalleAdjunto(archivo)}` } : undefined
    setPendientes((p) => [...p, { mensajeId: id, canalId, autorUid: miUid, contenido: limpio, creadoEn: horaCorta(ahora), creadoMs: ahora.getTime(), enviando: true, ...(adjunto ? { adjunto } : {}) }])

    const mandar = (adjuntoId?: string) => {
      obtenerSocket().emit('mensaje:enviar', { servidorId, canalId, contenido: limpio, ...(adjuntoId ? { adjunto: adjuntoId } : {}) }, (r: Respuesta) => {
        setPendientes((p) => p.filter((m) => m.mensajeId !== id))
        if (r?.ok && r.mensaje) setMensajes((actuales) => juntar(actuales, [desdeSocket(r.mensaje!)]))
        else notify('error', 'No se envió tu mensaje', errorDeMensaje(r?.error))
      })
    }

    if (!archivo) return mandar()
    // primero se sube el archivo y luego se manda el mensaje con su id
    subirAdjunto(servidorId, canalId, archivo).then(mandar, (e) => {
      setPendientes((p) => p.filter((m) => m.mensajeId !== id))
      notify('error', 'No se envió tu archivo', mensajeDeError(e))
    })
  }

  /** Descarga el archivo adjunto de un mensaje con un enlace temporal. */
  const descargar = async (m: Mensaje) => {
    try {
      const url = await urlAdjunto(servidorId, canalId, m.mensajeId)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = m.adjunto?.titulo ?? ''
      enlace.rel = 'noopener'
      enlace.click()
    } catch (e) {
      notify('error', 'No se pudo descargar el archivo', mensajeDeError(e))
    }
  }

  /** Edita uno de mis mensajes. Resuelve true si el servidor lo guardó. */
  const editar = (mensajeId: string, contenido: string): Promise<boolean> => {
    const limpio = contenido.trim()
    if (!limpio) return Promise.resolve(false)
    return new Promise((resolve) => {
      obtenerSocket().emit('mensaje:editar', { servidorId, canalId, mensajeId, contenido: limpio }, (r: Respuesta<EdicionSocket>) => {
        if (r?.ok && r.mensaje) setMensajes((actuales) => aplicarEdicion(actuales, r.mensaje!))
        else notify('error', 'No se guardó la edición', errorDeMensaje(r?.error))
        resolve(Boolean(r?.ok))
      })
    })
  }

  /** Borra un mensaje (mío, o de otra persona si soy propietario o admin). */
  const borrar = (mensajeId: string): Promise<boolean> =>
    new Promise((resolve) => {
      obtenerSocket().emit('mensaje:borrar', { servidorId, canalId, mensajeId }, (r: Respuesta) => {
        // si ya no existia, igual se quita de la pantalla
        if (r?.ok || r?.error === 'no-existe') setMensajes((actuales) => actuales.filter((m) => m.mensajeId !== mensajeId))
        if (!r?.ok) notify('error', 'No se eliminó el mensaje', errorDeMensaje(r?.error))
        resolve(Boolean(r?.ok))
      })
    })

  const reintentar = () => {
    setEstado('conectando')
    setError('')
    setIntento(intento + 1)
  }

  const todos: MensajeVista[] = [...mensajes, ...pendientes]
  return { mensajes: todos, cargando, errorCarga, estado, error, enviar, descargar, editar, borrar, reintentar }
}
