import { beforeEach, describe, expect, it, vi } from 'vitest'
import { socketFalso } from '../test/socketFalso'

vi.mock('firebase/firestore', async () => (await import('../test/firestoreMock')).mockFirestore)
vi.mock('../lib/firebase', () => ({ db: { tipo: 'db' }, auth: {} }))
vi.mock('./authService', () => ({ cerrarSesion: vi.fn() }))
vi.mock('../lib/socket', async () => {
  const real = await vi.importActual<typeof import('../lib/socket')>('../lib/socket')
  return { mensajeErrorSocket: real.mensajeErrorSocket, obtenerSocket: () => socketFalso }
})

import { registro, reiniciar } from '../test/firestoreMock'
import { iniciarComoYo } from '../test/fixtures'
import { recordingLibraryService, recordingService, subirGrabacion, textoDuracionTotal, textoTamano } from './grabaciones'

const marca = (fecha: Date) => ({ toDate: () => fecha, toMillis: () => fecha.getTime() })
const MB = 1024 * 1024

function grabacionDoc(id: string, fecha: Date, extra: Record<string, unknown> = {}) {
  registro.docs.set(`servidores/A/sesiones/s1/grabaciones/${id}`, {
    servidorId: 'A', sesionId: 's1', titulo: 'Grabación de Sala', canalNombre: 'Sala', fecha: marca(fecha),
    duracion: '00:12:30', creadorUid: 'ana', tamano: 5 * MB, ruta: `A/s1/${id}.webm`, estado: 'lista', aceptaron: 3, participantes: 3, ...extra,
  })
}

// responde al último evento emitido con ese nombre
const responder = (evento: string, r: object) => socketFalso.ultimo(evento)!.responder!(r)
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('grabaciones (TW 19)', () => {
  beforeEach(() => {
    reiniciar()
    iniciarComoYo()
    socketFalso.reiniciar()
  })

  it('textos de tamaño y duración', () => {
    expect(textoTamano(0)).toBe('0 KB')
    expect(textoTamano(850 * 1024)).toBe('850 KB')
    expect(textoTamano(23.1 * MB)).toBe('23.1 MB')
    expect(textoDuracionTotal(['00:24:18', '00:12:30'])).toBe('37 min')
    expect(textoDuracionTotal(['01:12:05', '00:58:40'])).toBe('2 h 11 min')
  })

  it('lee la grabación de una sesión con su hora de inicio', async () => {
    const inicio = new Date()
    inicio.setHours(16, 20, 1)
    grabacionDoc('g1', inicio)
    const g = await recordingService.getBySession('A', 's1')
    expect(g).toMatchObject({ grabacionId: 'g1', servidorId: 'A', sesionId: 's1', duracion: '00:12:30', tamano: '5.0 MB', bytes: 5 * MB, inicioHora: '16:20:01', aceptaron: 3 })
    expect(g?.fecha).toMatch(/^Hoy, 16:20$/)
    expect(await recordingService.getBySession('A', 'sin-grabar')).toBeNull()
  })

  it('la biblioteca resume las grabaciones del servidor, de la más reciente a la más antigua', async () => {
    grabacionDoc('vieja', new Date(Date.now() - 400 * 24 * 3_600_000))
    grabacionDoc('nueva', new Date())
    const b = await recordingLibraryService.getByServer('A')
    expect(registro.lecturas).toContain('grupo:grabaciones')
    expect(b.items.map((i) => i.id)).toEqual(['nueva', 'vieja'])
    expect(b.items[0]).toMatchObject({ servidorId: 'A', sesionId: 's1', duracion: '12:30', tamano: '5.0 MB' })
    expect(b.resumen).toEqual({ esteMes: 1, duracionTotal: '25 min', usadoMb: 10, limiteMb: 1024 })
  })

  it('sube el audio con el enlace firmado y luego avisa al servidor', async () => {
    const subir = vi.fn().mockResolvedValue({ ok: true })
    const audio = new Blob(['x'], { type: 'audio/webm' })
    const promesa = subirGrabacion('arch-1', audio, subir as unknown as typeof fetch)

    expect(socketFalso.ultimo('grabacion:subida')!.datos).toEqual({ archivo: 'arch-1' })
    responder('grabacion:subida', { ok: true, url: 'https://supabase.test/subir?token=t' })
    await tick()
    expect(subir).toHaveBeenCalledWith('https://supabase.test/subir?token=t', expect.objectContaining({ method: 'PUT', body: audio }))
    expect(subir.mock.calls[0][1].headers['content-type']).toBe('audio/webm')

    await tick()
    expect(socketFalso.ultimo('grabacion:guardada')!.datos).toEqual({ archivo: 'arch-1' })
    responder('grabacion:guardada', { ok: true })
    await expect(promesa).resolves.toBeUndefined()
  })

  it('explica por qué no se pudo subir', async () => {
    const subir = vi.fn().mockResolvedValue({ ok: false })
    const sinServidor = subirGrabacion('a', new Blob(['x']), subir as unknown as typeof fetch)
    responder('grabacion:subida', { ok: false, error: 'sin-almacenamiento' })
    await expect(sinServidor).rejects.toThrow(/almacenamiento/)

    const fallaPut = subirGrabacion('a', new Blob(['x']), subir as unknown as typeof fetch)
    responder('grabacion:subida', { ok: true, url: 'https://x' })
    await expect(fallaPut).rejects.toThrow(/subir el audio/)
    expect(socketFalso.todos('grabacion:guardada')).toHaveLength(0)
  })

  it('pide el enlace para escuchar y traduce los errores', async () => {
    const g = { servidorId: 'A', sesionId: 's1', grabacionId: 'g1' }
    const ok = recordingService.url(g)
    expect(socketFalso.ultimo('grabacion:url')!.datos).toEqual(g)
    responder('grabacion:url', { ok: true, url: 'https://supabase.test/bajar' })
    await expect(ok).resolves.toBe('https://supabase.test/bajar')

    const ajeno = recordingService.url(g)
    responder('grabacion:url', { ok: false, error: 'sin-permiso' })
    await expect(ajeno).rejects.toMatchObject({ status: 403 })
  })
})
