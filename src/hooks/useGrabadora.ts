import { useEffect, useRef, useState } from 'react'
import { subirGrabacion } from '../services'
import { mensajeDeError } from '../services/errores'
import { useUiStore } from '../store/uiStore'

export type EstadoGrabadora = 'inactiva' | 'grabando' | 'subiendo' | 'guardada' | 'error'

interface Opciones {
  /** true mientras el servidor diga «grabando» y yo sea quien pidió la grabación. */
  grabando: boolean
  /** Nombre del archivo que asignó el servidor. */
  archivo: string | null | undefined
  /** Mi micrófono. */
  pista: MediaStreamTrack | null
  /** Audio de cada persona de la llamada (WebRTC). */
  remotos: Record<string, MediaStream>
}

const MIME_PREFERIDO = 'audio/webm;codecs=opus'

/** El navegador puede grabar audio de la llamada (Chrome, Edge y Firefox). */
export const grabadoraDisponible = () =>
  typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && typeof window.AudioContext !== 'undefined'

interface Grabacion {
  archivo: string
  contexto: AudioContext
  destino: MediaStreamAudioDestinationNode
  fuentes: Map<string, MediaStreamAudioSourceNode>
  grabadora: MediaRecorder
  partes: Blob[]
}

/**
 * TW 19 · Graba la llamada en el navegador de quien la pidió.
 * Mezcla con Web Audio mi micrófono y el audio de cada participante en un solo flujo y lo
 * graba con MediaRecorder. Cuando la grabación termina (alguien la detiene, sale quien la
 * pidió o entra alguien sin consentimiento), sube el archivo con `subirGrabacion`.
 */
export function useGrabadora({ grabando, archivo, pista, remotos }: Opciones): EstadoGrabadora {
  const notify = useUiStore((s) => s.notify)
  const [estado, setEstado] = useState<EstadoGrabadora>('inactiva')
  const actual = useRef<Grabacion | null>(null)
  // lo último de pista y remotos, para conectarlos al empezar
  const entradas = useRef({ pista, remotos })
  entradas.current = { pista, remotos }

  // conecta a la mezcla lo que entró a la llamada y quita lo que salió
  function sincronizar(g: Grabacion) {
    const quiero = new Map<string, MediaStream>()
    const { pista: miPista, remotos: suyos } = entradas.current
    if (miPista) quiero.set(`yo:${miPista.id}`, new MediaStream([miPista]))
    for (const [uid, stream] of Object.entries(suyos)) {
      if (stream.getAudioTracks().length) quiero.set(`${uid}:${stream.id}`, stream)
    }
    for (const [clave, fuente] of g.fuentes) {
      if (quiero.has(clave)) continue
      fuente.disconnect()
      g.fuentes.delete(clave)
    }
    for (const [clave, stream] of quiero) {
      if (g.fuentes.has(clave)) continue
      const fuente = g.contexto.createMediaStreamSource(stream)
      fuente.connect(g.destino)
      g.fuentes.set(clave, fuente)
    }
  }

  function empezar(nombre: string) {
    if (!grabadoraDisponible()) {
      setEstado('error')
      notify('error', 'Este navegador no puede grabar', 'Usa Chrome, Edge o Firefox para grabar la llamada.')
      return
    }
    const contexto = new AudioContext()
    const destino = contexto.createMediaStreamDestination()
    const mimeType = MediaRecorder.isTypeSupported(MIME_PREFERIDO) ? MIME_PREFERIDO : 'audio/webm'
    const grabadora = new MediaRecorder(destino.stream, { mimeType, audioBitsPerSecond: 64_000 })
    const g: Grabacion = { archivo: nombre, contexto, destino, fuentes: new Map(), grabadora, partes: [] }
    grabadora.ondataavailable = (e) => {
      if (e.data.size > 0) g.partes.push(e.data)
    }
    grabadora.onstop = () => {
      for (const fuente of g.fuentes.values()) fuente.disconnect()
      void contexto.close()
      const audio = new Blob(g.partes, { type: 'audio/webm' })
      setEstado('subiendo')
      notify('info', 'Guardando la grabación', 'Subiendo el audio; puedes seguir en la llamada.')
      subirGrabacion(g.archivo, audio)
        .then(() => {
          setEstado('guardada')
          notify('exito', 'Grabación guardada', 'Ya está en Grabaciones y en el historial de la sesión.')
        })
        .catch((e: unknown) => {
          setEstado('error')
          notify('error', 'No se pudo guardar la grabación', mensajeDeError(e))
        })
    }
    actual.current = g
    sincronizar(g)
    grabadora.start(1000)
    setEstado('grabando')
  }

  function terminar() {
    const g = actual.current
    actual.current = null
    if (g && g.grabadora.state !== 'inactive') g.grabadora.stop()
  }

  // empieza cuando el servidor dice «grabando» y termina cuando deja de decirlo
  useEffect(() => {
    if (grabando && archivo && actual.current?.archivo !== archivo) {
      terminar()
      empezar(archivo)
    } else if (!grabando && actual.current) {
      terminar()
    }
    // empezar y terminar solo usan refs y notify
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grabando, archivo])

  // alguien entró o salió de la llamada, o cambió mi micrófono
  useEffect(() => {
    if (actual.current) sincronizar(actual.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pista, remotos])

  // si salgo de la sala mientras grabo, se corta y se sube lo grabado
  useEffect(() => () => terminar(), [])

  return estado
}
