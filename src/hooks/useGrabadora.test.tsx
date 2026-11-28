import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const subirGrabacion = vi.fn()
vi.mock('../services', () => ({ subirGrabacion: (...a: unknown[]) => subirGrabacion(...a) }))
const notify = vi.fn()
vi.mock('../store/uiStore', () => ({ useUiStore: (sel: (s: { notify: typeof notify }) => unknown) => sel({ notify }) }))

import { useGrabadora } from './useGrabadora'

// Web Audio y MediaRecorder falsos (jsdom no los tiene)
const conectadas: string[] = []
let grabadoras: FakeRecorder[] = []
class FakeStream {
  tracks: { id: string }[]
  id: string
  constructor(tracks: { id: string }[] = [{ id: 'x' }], id = `st-${tracks.map((t) => t.id).join('-')}`) {
    this.tracks = tracks
    this.id = id
  }
  getAudioTracks() {
    return this.tracks
  }
}
class FakeContext {
  createMediaStreamDestination() {
    return { stream: new FakeStream([{ id: 'mezcla' }]) }
  }
  createMediaStreamSource(stream: FakeStream) {
    return {
      connect: () => conectadas.push(stream.id),
      disconnect: () => conectadas.splice(conectadas.indexOf(stream.id), 1),
    }
  }
  close() {
    return Promise.resolve()
  }
}
class FakeRecorder {
  static isTypeSupported = () => true
  state = 'inactive'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  stream: FakeStream
  opciones: { mimeType: string }
  constructor(stream: FakeStream, opciones: { mimeType: string }) {
    this.stream = stream
    this.opciones = opciones
    grabadoras.push(this)
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['audio'], { type: 'audio/webm' }) })
    this.onstop?.()
  }
}

const pista = { id: 'mic' } as unknown as MediaStreamTrack
const remoto = (id: string) => new FakeStream([{ id }], `remoto-${id}`) as unknown as MediaStream

describe('useGrabadora (TW 19)', () => {
  beforeEach(() => {
    conectadas.length = 0
    grabadoras = []
    subirGrabacion.mockReset()
    subirGrabacion.mockResolvedValue(undefined)
    notify.mockReset()
    vi.stubGlobal('AudioContext', FakeContext)
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    vi.stubGlobal('MediaStream', class extends FakeStream {
      constructor(tracks: { id: string }[]) {
        super(tracks, `local-${tracks[0].id}`)
      }
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const montar = (props: { grabando: boolean; archivo?: string | null; remotos?: Record<string, MediaStream> }) =>
    renderHook((p) => useGrabadora({ pista, remotos: {}, archivo: null, ...p }), { initialProps: props })

  it('no graba si no soy quien la pidió o aún no hay archivo', () => {
    montar({ grabando: false, archivo: 'a1' })
    montar({ grabando: true, archivo: null })
    expect(grabadoras).toHaveLength(0)
  })

  it('mezcla mi micrófono con cada participante, y suma a quien entra', () => {
    const { result, rerender } = montar({ grabando: true, archivo: 'a1', remotos: { beto: remoto('b') } })
    expect(result.current).toBe('grabando')
    expect(grabadoras).toHaveLength(1)
    expect(grabadoras[0].opciones.mimeType).toBe('audio/webm;codecs=opus')
    expect(conectadas.sort()).toEqual(['local-mic', 'remoto-b'])

    rerender({ grabando: true, archivo: 'a1', remotos: { beto: remoto('b'), caro: remoto('c') } })
    expect(conectadas.sort()).toEqual(['local-mic', 'remoto-b', 'remoto-c'])
    rerender({ grabando: true, archivo: 'a1', remotos: { caro: remoto('c') } })
    expect(conectadas.sort()).toEqual(['local-mic', 'remoto-c'])
  })

  it('al terminar la grabación sube el audio con el nombre que dio el servidor', async () => {
    const { result, rerender } = montar({ grabando: true, archivo: 'a1' })
    rerender({ grabando: false, archivo: null })
    expect(subirGrabacion).toHaveBeenCalledTimes(1)
    const [archivo, audio] = subirGrabacion.mock.calls[0]
    expect(archivo).toBe('a1')
    expect((audio as Blob).type).toBe('audio/webm')
    await waitFor(() => expect(result.current).toBe('guardada'))
    expect(notify).toHaveBeenLastCalledWith('exito', 'Grabación guardada', expect.any(String))
  })

  it('si salgo de la sala mientras grabo, sube lo grabado', () => {
    const { unmount } = montar({ grabando: true, archivo: 'a1' })
    unmount()
    expect(subirGrabacion).toHaveBeenCalledWith('a1', expect.any(Blob))
  })

  it('avisa si no se pudo subir', async () => {
    subirGrabacion.mockRejectedValue(new Error('sin red'))
    const { result, rerender } = montar({ grabando: true, archivo: 'a1' })
    act(() => rerender({ grabando: false, archivo: null }))
    await waitFor(() => expect(result.current).toBe('error'))
    // los errores desconocidos se muestran con el texto genérico de la app
    expect(notify).toHaveBeenLastCalledWith('error', 'No se pudo guardar la grabación', expect.stringMatching(/error inesperado/))
  })

  it('sin MediaRecorder avisa que el navegador no puede grabar', () => {
    vi.stubGlobal('MediaRecorder', undefined)
    const { result } = montar({ grabando: true, archivo: 'a1' })
    expect(result.current).toBe('error')
    expect(notify).toHaveBeenCalledWith('error', 'Este navegador no puede grabar', expect.any(String))
  })
})
