import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { socketFalso } from '../test/socketFalso'

vi.mock('../lib/socket', () => ({ obtenerSocket: () => socketFalso }))

import { CADUCA_ESCRITURA_MS, PAUSA_ESCRITURA_MS, textoEscritura, useEscritura } from './useEscritura'

const aviso = (uid: string, escribiendo: boolean, canalId = 'general') => ({ servidorId: 'A', canalId, uid, escribiendo })
const enviados = () => socketFalso.todos('escritura').map((e) => (e.datos as { escribiendo: boolean }).escribiendo)

describe('useEscritura (TW 10)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    socketFalso.reiniciar()
  })
  afterEach(() => vi.useRealTimers())

  it('muestra a quien escribe en este canal y lo quita cuando deja de escribir', () => {
    const { result } = renderHook(() => useEscritura('A', 'general', 'yo'))
    act(() => socketFalso.disparar('escritura:estado', aviso('ana', true)))
    act(() => socketFalso.disparar('escritura:estado', aviso('beto', true)))
    expect(result.current.escriben).toEqual(['ana', 'beto'])
    act(() => socketFalso.disparar('escritura:estado', aviso('ana', false)))
    expect(result.current.escriben).toEqual(['beto'])
  })

  it('ignora otros canales y mis propios avisos', () => {
    const { result } = renderHook(() => useEscritura('A', 'general', 'yo'))
    act(() => socketFalso.disparar('escritura:estado', aviso('ana', true, 'otro')))
    act(() => socketFalso.disparar('escritura:estado', aviso('yo', true)))
    expect(result.current.escriben).toEqual([])
  })

  it('quita a alguien si nunca llega su aviso de que terminó, y a todos al perder la conexión', () => {
    const { result } = renderHook(() => useEscritura('A', 'general', 'yo'))
    act(() => socketFalso.disparar('escritura:estado', aviso('ana', true)))
    act(() => vi.advanceTimersByTime(CADUCA_ESCRITURA_MS))
    expect(result.current.escriben).toEqual([])
    act(() => socketFalso.disparar('escritura:estado', aviso('beto', true)))
    act(() => socketFalso.disparar('disconnect'))
    expect(result.current.escriben).toEqual([])
  })

  it('avisa una sola vez al empezar y avisa que terminé tras una pausa', () => {
    const { result } = renderHook(() => useEscritura('A', 'general', 'yo'))
    act(() => result.current.avisar('h'))
    act(() => result.current.avisar('ho'))
    act(() => result.current.avisar('hol'))
    expect(enviados()).toEqual([true])
    expect(socketFalso.ultimo('escritura')!.datos).toEqual({ servidorId: 'A', canalId: 'general', escribiendo: true })
    act(() => vi.advanceTimersByTime(PAUSA_ESCRITURA_MS))
    expect(enviados()).toEqual([true, false])
  })

  it('borrar todo el texto o enviar el mensaje apaga el indicador', () => {
    const { result } = renderHook(() => useEscritura('A', 'general', 'yo'))
    act(() => result.current.avisar('hola'))
    act(() => result.current.avisar('   '))
    act(() => result.current.avisar('otra vez'))
    act(() => result.current.terminar())
    expect(enviados()).toEqual([true, false, true, false])
    act(() => vi.advanceTimersByTime(PAUSA_ESCRITURA_MS))
    expect(enviados()).toEqual([true, false, true, false])
  })

  it('al cambiar de canal avisa en el anterior que ya no escribo', () => {
    const { result, rerender } = renderHook(({ canal }) => useEscritura('A', canal, 'yo'), { initialProps: { canal: 'general' } })
    act(() => result.current.avisar('hola'))
    rerender({ canal: 'otro' })
    expect(socketFalso.ultimo('escritura')!.datos).toEqual({ servidorId: 'A', canalId: 'general', escribiendo: false })
  })

  it('sin conexión no manda nada', () => {
    socketFalso.connected = false
    const { result } = renderHook(() => useEscritura('A', 'general', 'yo'))
    act(() => result.current.avisar('hola'))
    expect(enviados()).toEqual([])
  })
})

describe('textoEscritura', () => {
  it('arma el texto según cuántas personas escriben', () => {
    expect(textoEscritura([])).toBeNull()
    expect(textoEscritura(['Ana'])).toEqual({ quien: 'Ana', verbo: 'está escribiendo…' })
    expect(textoEscritura(['Ana', 'Beto'])).toEqual({ quien: 'Ana y Beto', verbo: 'están escribiendo…' })
    expect(textoEscritura(['Ana', 'Beto', 'Caro'])).toEqual({ quien: 'Varias personas', verbo: 'están escribiendo…' })
  })
})
