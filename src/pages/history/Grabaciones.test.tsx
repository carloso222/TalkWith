import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BibliotecaGrabaciones } from '../../mocks/recordings'
import { ApiError } from '../../services/errores'

const biblioteca = vi.hoisted(() => vi.fn())

vi.mock('../../services', () => ({
  recordingLibraryService: { getByServer: biblioteca },
  recordingService: { url: vi.fn() },
}))

import Grabaciones from './Grabaciones'

const resumen = { esteMes: 1, duracionTotal: '24 min', usadoMb: 23, limiteMb: 1024 }
const conGrabacion: BibliotecaGrabaciones = {
  resumen,
  items: [
    {
      id: 'g1', servidorId: 'A', sesionId: 's1', titulo: 'Revisión del flujo', canalNombre: 'Sala principal', fecha: 'Hoy, 16:20', duracion: '24:18',
      creador: { nombre: 'Carlos', iniciales: 'CA', color: '#c4b5fd' }, aceptaron: 4, participantes: 4, tamano: '23.1 MB',
    },
  ],
}

const abrir = () =>
  render(
    <MemoryRouter initialEntries={['/app/s/A/grabaciones']}>
      <Routes>
        <Route path="/app/s/:serverId/grabaciones" element={<Grabaciones />} />
      </Routes>
    </MemoryRouter>,
  )

describe('Grabaciones (consume la API)', () => {
  beforeEach(() => {
    biblioteca.mockReset()
  })

  it('mientras llegan los datos muestra el estado de carga', () => {
    biblioteca.mockReturnValue(new Promise(() => {}))
    abrir()
    expect(document.querySelector('[aria-busy]')).not.toBeNull()
    expect(screen.queryByText('Aún no hay grabaciones')).toBeNull()
  })

  it('con datos lista las grabaciones y su consentimiento', async () => {
    biblioteca.mockResolvedValue(conGrabacion)
    abrir()
    expect(await screen.findByText('Revisión del flujo')).toBeInTheDocument()
    expect(screen.getByText('4 de 4 aceptaron')).toBeInTheDocument()
  })

  it('sin grabaciones muestra el estado vacío', async () => {
    biblioteca.mockResolvedValue({ resumen, items: [] })
    abrir()
    expect(await screen.findByText('Aún no hay grabaciones')).toBeInTheDocument()
  })

  it('si la API falla muestra el error y permite reintentar', async () => {
    biblioteca.mockRejectedValueOnce(new ApiError(403, 'No tienes permiso para ver este contenido.'))
    abrir()
    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No pudimos cargar las grabaciones')
    expect(aviso).toHaveTextContent('No tienes permiso')

    biblioteca.mockResolvedValue(conGrabacion)
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Revisión del flujo')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
