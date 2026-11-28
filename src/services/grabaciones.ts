import { collection, collectionGroup, getDocs, limit, orderBy, query, where, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { mensajeErrorSocket, obtenerSocket } from '../lib/socket'
import { fechaSesion, horaTexto } from '../lib/time'
import type { BibliotecaGrabaciones, GrabacionItem } from '../mocks/recordings'
import type { Grabacion } from '../types'
import { ApiError } from './errores'
import { aApiError } from './firestore/errores'
import { userService } from './userService'

/**
 * TW 19 · Grabaciones. El audio vive en Supabase Storage (bucket privado) y los metadatos en
 * `servidores/{s}/sesiones/{ses}/grabaciones/{id}`, que escribe el servidor de socket.io.
 * El navegador nunca tiene llaves de Supabase: pide enlaces firmados al servidor.
 */

// el plan gratis de supabase incluye 1 GB de almacenamiento
export const LIMITE_MB = 1024
const MB = 1024 * 1024

interface RespuestaSocket {
  ok: boolean
  error?: string
  url?: string
}

/** Texto del error de un evento de grabación. */
export function errorArchivo(codigo?: string): string {
  if (codigo === 'sin-almacenamiento') return 'El servidor no tiene configurado el almacenamiento de grabaciones.'
  if (codigo === 'sin-grabacion') return 'La grabación ya no está disponible para subir.'
  if (codigo === 'sin-archivo') return 'El audio no llegó al almacenamiento.'
  if (codigo === 'muy-grande') return 'La grabación es demasiado grande (máximo 100 MB).'
  if (codigo === 'no-existe') return 'Esa grabación ya no existe.'
  return mensajeErrorSocket(codigo)
}

const pedir = (evento: string, datos: object) =>
  new Promise<RespuestaSocket>((resolve) => obtenerSocket().emit(evento, datos, (r: RespuestaSocket) => resolve(r ?? { ok: false })))

/** «23.1 MB» o «850 KB». */
export function textoTamano(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  return bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** «1 h 12 min» o «24 min» a partir de duraciones «00:24:18». */
export function textoDuracionTotal(duraciones: string[]): string {
  const segundos = duraciones.reduce((t, d) => t + d.split(':').map(Number).reduce((a, n) => a * 60 + (Number.isFinite(n) ? n : 0), 0), 0)
  const minutos = Math.round(segundos / 60)
  if (minutos < 60) return `${minutos} min`
  return `${Math.floor(minutos / 60)} h ${minutos % 60} min`
}

// "00:24:18" se muestra como "24:18" si dura menos de una hora
const duracionCorta = (d: string) => (d.startsWith('00:') ? d.slice(3) : d)

export function aGrabacion(snap: QueryDocumentSnapshot<DocumentData>): Grabacion {
  const d = snap.data()
  const inicio: Date | null = typeof d.fecha?.toDate === 'function' ? d.fecha.toDate() : null
  return {
    grabacionId: snap.id,
    sesionId: String(d.sesionId ?? ''),
    servidorId: String(d.servidorId ?? ''),
    titulo: String(d.titulo ?? 'Grabación'),
    canalNombre: String(d.canalNombre ?? ''),
    fecha: inicio ? fechaSesion(inicio) : '',
    inicioHora: inicio ? horaTexto(inicio) : undefined,
    fechaMs: inicio?.getTime() ?? 0,
    duracion: String(d.duracion ?? '00:00:00'),
    creadorUid: String(d.creadorUid ?? ''),
    tamano: textoTamano(Number(d.tamano ?? 0)),
    bytes: Number(d.tamano ?? 0),
    aceptaron: Number(d.aceptaron ?? 0),
    participantes: Number(d.participantes ?? 0),
  }
}

export const recordingService = {
  /** Grabaciones de un servidor, de la más reciente a la más antigua. */
  getByServer: async (servidorId: string): Promise<Grabacion[]> => {
    if (!servidorId) return []
    try {
      const snap = await getDocs(query(collectionGroup(db, 'grabaciones'), where('servidorId', '==', servidorId), orderBy('fecha', 'desc'), limit(100)))
      return snap.docs.map(aGrabacion)
    } catch (e) {
      throw aApiError(e)
    }
  },
  /** La grabación de una sesión (la más reciente si hubo varias), o null. */
  getBySession: async (servidorId: string, sesionId: string): Promise<Grabacion | null> => {
    if (!servidorId || !sesionId) return null
    try {
      const snap = await getDocs(collection(db, 'servidores', servidorId, 'sesiones', sesionId, 'grabaciones'))
      const todas = snap.docs.map(aGrabacion).sort((a, b) => (b.fechaMs ?? 0) - (a.fechaMs ?? 0))
      return todas[0] ?? null
    } catch (e) {
      throw aApiError(e)
    }
  },
  /** Enlace temporal (1 hora) para escuchar o descargar; el servidor revisa que seas miembro. */
  url: async (g: Pick<Grabacion, 'servidorId' | 'sesionId' | 'grabacionId'>): Promise<string> => {
    const r = await pedir('grabacion:url', { servidorId: g.servidorId, sesionId: g.sesionId, grabacionId: g.grabacionId })
    if (!r.ok || !r.url) throw new ApiError(r.error === 'sin-permiso' ? 403 : r.error === 'no-existe' ? 404 : 503, errorArchivo(r.error))
    return r.url
  },
  /** La entrega todavía no borra grabaciones: solo se muestra la confirmación. */
  remove: async (_grabacionId: string) => true,
}

/**
 * Sube el audio que grabé (solo quien pidió la grabación puede): pide el enlace firmado,
 * sube el archivo directo a Supabase y avisa al servidor para que guarde los metadatos.
 */
export async function subirGrabacion(archivo: string, audio: Blob, subir: typeof fetch = fetch): Promise<void> {
  const enlace = await pedir('grabacion:subida', { archivo })
  if (!enlace.ok || !enlace.url) throw new ApiError(503, errorArchivo(enlace.error))
  const r = await subir(enlace.url, {
    method: 'PUT',
    body: audio,
    headers: { 'content-type': audio.type || 'audio/webm', 'cache-control': 'max-age=3600', 'x-upsert': 'false' },
  })
  if (!r.ok) throw new ApiError(503, 'No se pudo subir el audio. Revisa tu conexión.')
  const guardada = await pedir('grabacion:guardada', { archivo })
  if (!guardada.ok) throw new ApiError(503, errorArchivo(guardada.error))
}

/** Pantalla 21: biblioteca de grabaciones de un servidor con su resumen. */
export const recordingLibraryService = {
  getByServer: async (servidorId: string): Promise<BibliotecaGrabaciones> => {
    const grabaciones = await recordingService.getByServer(servidorId)
    await Promise.all([...new Set(grabaciones.map((g) => g.creadorUid))].filter(Boolean).map((uid) => userService.getById(uid)))
    const ahora = new Date()
    const items: GrabacionItem[] = grabaciones.map((g) => {
      const autor = userService.find(g.creadorUid)
      return {
        id: g.grabacionId,
        servidorId: g.servidorId,
        sesionId: g.sesionId,
        titulo: g.titulo,
        canalNombre: g.canalNombre,
        fecha: g.fecha,
        duracion: duracionCorta(g.duracion),
        creador: { nombre: autor?.nombre ?? 'Alguien', iniciales: autor?.iniciales ?? '?', color: autor?.color ?? '#6366f1' },
        aceptaron: g.aceptaron,
        participantes: g.participantes,
        tamano: g.tamano,
      }
    })
    const delMes = grabaciones.filter((g) => {
      const f = new Date(g.fechaMs ?? 0)
      return f.getFullYear() === ahora.getFullYear() && f.getMonth() === ahora.getMonth()
    })
    return {
      resumen: {
        esteMes: delMes.length,
        duracionTotal: textoDuracionTotal(grabaciones.map((g) => g.duracion)),
        usadoMb: Math.round((grabaciones.reduce((t, g) => t + (g.bytes ?? 0), 0) / MB) * 10) / 10,
        limiteMb: LIMITE_MB,
      },
      items,
    }
  },
}
