import { useEffect } from 'react'
import { obtenerSocket } from '../lib/socket'
import { useLlamadasStore } from '../store/llamadasStore'
import { usePresenciaStore } from '../store/presenciaStore'
import type { ParticipanteLlamada } from '../types'

type Llamadas = Record<string, ParticipanteLlamada[]>

/**
 * Pide al servidor quien esta en cada canal de voz del servidor y lo mantiene al dia.
 * La misma respuesta trae quien de sus miembros tiene la app abierta (presencia, TW 10).
 */
export function useLlamadasServidor(servidorId: string): Llamadas {
  const ponerLlamadas = useLlamadasStore((s) => s.ponerLlamadas)
  const ponerPresencia = usePresenciaStore((s) => s.poner)

  useEffect(() => {
    if (!servidorId) return
    const socket = obtenerSocket()

    const ver = () => {
      socket.emit('servidor:ver', { servidorId }, (r: { ok: boolean; llamadas?: Llamadas; presencia?: Record<string, boolean> }) => {
        if (!r?.ok) return
        ponerLlamadas(servidorId, r.llamadas ?? {})
        if (r.presencia) ponerPresencia(r.presencia)
      })
    }
    const alCambiarPresencia = (aviso: { uid: string; enLinea: boolean }) => {
      if (typeof aviso?.uid === 'string') ponerPresencia({ [aviso.uid]: aviso.enLinea === true })
    }
    const alCambiar = (aviso: { servidorId: string; llamadas: Llamadas }) => {
      if (aviso.servidorId === servidorId) ponerLlamadas(servidorId, aviso.llamadas)
    }

    socket.on('connect', ver)
    socket.on('servidor:llamadas', alCambiar)
    socket.on('presencia:cambio', alCambiarPresencia)
    if (socket.connected) ver()

    return () => {
      socket.off('connect', ver)
      socket.off('servidor:llamadas', alCambiar)
      socket.off('presencia:cambio', alCambiarPresencia)
    }
  }, [servidorId, ponerLlamadas, ponerPresencia])

  return useLlamadasStore((s) => s.porServidor[servidorId]) ?? {}
}
