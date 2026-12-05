import { mensajeErrorSocket, obtenerSocket } from '../lib/socket'
import { ApiError } from './errores'
import { textoTamano } from './grabaciones'

// tamano maximo de un adjunto (igual que el servidor)
export const MAX_ADJUNTO_MB = 25

// extensiones permitidas (igual que el servidor)
export const EXTENSIONES_ADJUNTO = [
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'heic',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt', 'csv', 'md', 'json',
  'zip', 'rar', '7z',
  'mp3', 'wav', 'ogg', 'm4a',
  'mp4', 'mov', 'webm',
]

// valor para el accept del input de archivos: ".jpg,.png,..."
export const ACCEPT_ADJUNTO = EXTENSIONES_ADJUNTO.map((e) => `.${e}`).join(',')

interface RespuestaSocket {
  ok: boolean
  error?: string
  id?: string
  url?: string
}

const pedir = (evento: string, datos: object) =>
  new Promise<RespuestaSocket>((resolve) => obtenerSocket().emit(evento, datos, (r: RespuestaSocket) => resolve(r ?? { ok: false })))

const extensionDe = (nombre: string) => (nombre.includes('.') ? nombre.split('.').pop()!.toLowerCase() : '')

/** texto de los errores al subir o bajar un adjunto */
export function errorAdjunto(codigo?: string): string {
  if (codigo === 'tipo-no-permitido') return 'Ese tipo de archivo no se puede adjuntar.'
  if (codigo === 'muy-grande') return `El archivo supera los ${MAX_ADJUNTO_MB} MB.`
  if (codigo === 'sin-almacenamiento') return 'El servidor no tiene configurado el almacenamiento de archivos.'
  if (codigo === 'sin-archivo') return 'El archivo no llegó al almacenamiento.'
  if (codigo === 'sin-adjunto') return 'El archivo ya no está disponible. Vuelve a adjuntarlo.'
  if (codigo === 'no-existe') return 'Ese archivo ya no existe.'
  return mensajeErrorSocket(codigo)
}

/** revisa el archivo antes de subirlo; regresa el error o '' si esta bien */
export function revisarAdjunto(archivo: File): string {
  if (!EXTENSIONES_ADJUNTO.includes(extensionDe(archivo.name))) return errorAdjunto('tipo-no-permitido')
  if (archivo.size === 0) return 'El archivo está vacío.'
  if (archivo.size > MAX_ADJUNTO_MB * 1024 * 1024) return errorAdjunto('muy-grande')
  return ''
}

/** "PDF · 2.3 MB", para mostrarlo antes de enviar */
export const detalleAdjunto = (archivo: File) => `${extensionDe(archivo.name).toUpperCase()} · ${textoTamano(archivo.size)}`

/**
 * sube un archivo del chat: pide el enlace firmado al servidor,
 * lo sube directo a supabase y regresa el id para mandarlo con el mensaje
 */
export async function subirAdjunto(servidorId: string, canalId: string, archivo: File, subir: typeof fetch = fetch): Promise<string> {
  const enlace = await pedir('adjunto:subida', { servidorId, canalId, nombre: archivo.name, tamano: archivo.size })
  if (!enlace.ok || !enlace.url || !enlace.id) throw new ApiError(503, errorAdjunto(enlace.error))
  const r = await subir(enlace.url, {
    method: 'PUT',
    body: archivo,
    headers: { 'content-type': archivo.type || 'application/octet-stream', 'x-upsert': 'false' },
  })
  if (!r.ok) throw new ApiError(503, 'No se pudo subir el archivo. Revisa tu conexión.')
  return enlace.id
}

/** enlace temporal para descargar el adjunto de un mensaje */
export async function urlAdjunto(servidorId: string, canalId: string, mensajeId: string): Promise<string> {
  const r = await pedir('adjunto:url', { servidorId, canalId, mensajeId })
  if (!r.ok || !r.url) throw new ApiError(r.error === 'sin-permiso' ? 403 : r.error === 'no-existe' ? 404 : 503, errorAdjunto(r.error))
  return r.url
}
