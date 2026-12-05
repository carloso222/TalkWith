import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResultadoBusqueda } from '../../types'

const buscar = vi.hoisted(() => vi.fn())

vi.mock('../../services', async (original) => ({
  ...(await original<typeof import('../../services')>()),
  searchService: { search: buscar },
  userService: { find: () => ({ uid: 'u', nombre: 'Ana', iniciales: 'AN', color: '#000', estado: 'en-linea' }), getById: vi.fn() },
}))

import Busqueda from './Busqueda'

const resultados = (n: number): ResultadoBusqueda[] =>
  Array.from({ length: n }, (_, i) => ({
    resultadoId: `m-${i}`, tipo: 'mensaje', servidorNombre: 'Estudio', ubicacion: '#general', autorUid: 'u',
    fragmento: `hola mundo ${i}`, cuando: 'Hoy', fechaMs: Date.now() - i, ruta: '/app/s/A/c/general',
  }))

function abrir() {
  render(<MemoryRouter><Busqueda /></MemoryRouter>)
}

// teclea letra por letra, sin dejar pasar tiempo entre una y otra
function escribir(texto: string) {
  const caja = screen.getByLabelText('Buscar mensajes y transcripciones')
  for (let i = 1; i <= texto.length; i++) fireEvent.change(caja, { target: { value: texto.slice(0, i) } })
}

describe('Búsqueda global', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    buscar.mockReset()
    buscar.mockResolvedValue([])
  })
  afterEach(() => vi.useRealTimers())

  it('al escribir rápido consulta el servicio una sola vez, 300 ms después de la última tecla', async () => {
    abrir()
    escribir('hola mundo')

    expect(buscar).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(299))
    expect(buscar).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(2))
    expect(buscar).toHaveBeenCalledTimes(1)
    expect(buscar).toHaveBeenCalledWith('hola mundo')
  })

  it('con la caja vacía no consulta el servicio', async () => {
    abrir()
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(buscar).not.toHaveBeenCalled()
  })

  it('pinta los resultados de 20 en 20 y permite ver el resto', async () => {
    buscar.mockResolvedValue(resultados(50))
    abrir()
    escribir('hola')
    await act(() => vi.advanceTimersByTimeAsync(400))

    const lista = screen.getByRole('list', { name: 'Resultados' })
    expect(lista.querySelectorAll('li')).toHaveLength(20)
    expect(screen.getByText(/50 resultados/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Mostrar más \(30\)/ }))
    expect(lista.querySelectorAll('li')).toHaveLength(40)
    fireEvent.click(screen.getByRole('button', { name: /Mostrar más \(10\)/ }))
    expect(lista.querySelectorAll('li')).toHaveLength(50)
    expect(screen.queryByRole('button', { name: /Mostrar más/ })).toBeNull()
  })
})
