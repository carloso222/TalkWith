import { useCallback, useEffect, useRef, useState } from 'react'
import { obtenerSocket } from '../lib/socket'

/** Sin teclear este tiempo, avisamos que dejamos de escribir. */
export const PAUSA_ESCRITURA_MS = 4000
/** Si nunca llega el aviso de que alguien dejó de escribir, lo quitamos tras este tiempo. */
export const CADUCA_ESCRITURA_MS = 15000

interface AvisoEscritura {
  servidorId: string
  canalId: string
  uid: string
  escribiendo: boolean
}

/**
 * Indicador «está escribiendo…» de un canal de texto (TW 10), por socket.io.
 *  - `escriben`: uids de las demás personas que escriben ahora en el canal.
 *  - `avisar(texto)`: llamarlo con cada cambio de la caja de mensaje.
 *  - `terminar()`: al enviar el mensaje (el servidor también lo apaga al recibirlo).
 */
export function useEscritura(servidorId: string, canalId: string, miUid: string) {
  const [escriben, setEscriben] = useState<string[]>([])
  const caducan = useRef(new Map<string, number>())
  const activo = useRef(false)
  const pausa = useRef<number | undefined>(undefined)

  const avisarAlServidor = useCallback(
    (escribiendo: boolean) => {
      if (activo.current === escribiendo) return
      activo.current = escribiendo
      const socket = obtenerSocket()
      if (socket.connected) socket.emit('escritura', { servidorId, canalId, escribiendo })
    },
    [servidorId, canalId],
  )

  const terminar = useCallback(() => {
    window.clearTimeout(pausa.current)
    avisarAlServidor(false)
  }, [avisarAlServidor])

  const avisar = useCallback(
    (texto: string) => {
      window.clearTimeout(pausa.current)
      if (!texto.trim()) return avisarAlServidor(false)
      avisarAlServidor(true)
      pausa.current = window.setTimeout(() => avisarAlServidor(false), PAUSA_ESCRITURA_MS)
    },
    [avisarAlServidor],
  )

  useEffect(() => {
    const socket = obtenerSocket()
    const timers = caducan.current
    const quitar = (uid: string) => {
      window.clearTimeout(timers.get(uid))
      timers.delete(uid)
      setEscriben((lista) => lista.filter((u) => u !== uid))
    }
    const alAvisar = (a: AvisoEscritura) => {
      if (a.servidorId !== servidorId || a.canalId !== canalId || a.uid === miUid) return
      if (!a.escribiendo) return quitar(a.uid)
      window.clearTimeout(timers.get(a.uid))
      timers.set(a.uid, window.setTimeout(() => quitar(a.uid), CADUCA_ESCRITURA_MS))
      setEscriben((lista) => (lista.includes(a.uid) ? lista : [...lista, a.uid]))
    }
    const olvidarATodos = () => {
      for (const t of timers.values()) window.clearTimeout(t)
      timers.clear()
      setEscriben([])
    }
    // sin conexión no sabemos quién sigue escribiendo; al volver, el servidor ya nos olvidó
    const alDesconectar = () => {
      olvidarATodos()
      activo.current = false
    }
    socket.on('escritura:estado', alAvisar)
    socket.on('disconnect', alDesconectar)
    return () => {
      socket.off('escritura:estado', alAvisar)
      socket.off('disconnect', alDesconectar)
      // no tocamos `activo`: el efecto de abajo avisa que dejé de escribir en este canal
      olvidarATodos()
    }
  }, [servidorId, canalId, miUid])

  // al cambiar de canal o salir, avisa que ya no escribo en el anterior
  useEffect(
    () => () => {
      window.clearTimeout(pausa.current)
      avisarAlServidor(false)
    },
    [avisarAlServidor],
  )

  return { escriben, avisar, terminar }
}

/** «Ana está escribiendo…», «Ana y Beto están escribiendo…» o «Varias personas están escribiendo…». */
export function textoEscritura(nombres: string[]): { quien: string; verbo: string } | null {
  if (nombres.length === 0) return null
  if (nombres.length === 1) return { quien: nombres[0], verbo: 'está escribiendo…' }
  if (nombres.length === 2) return { quien: `${nombres[0]} y ${nombres[1]}`, verbo: 'están escribiendo…' }
  return { quien: 'Varias personas', verbo: 'están escribiendo…' }
}
