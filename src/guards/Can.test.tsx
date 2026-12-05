import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('firebase/firestore', async () => (await import('../test/firestoreMock')).mockFirestore)
vi.mock('../lib/firebase', () => ({ db: {}, auth: {} }))
vi.mock('../services/authService', () => ({ cerrarSesion: vi.fn() }))

import type { Rol } from '../types'
import { iniciarComoYo, poblarServidor } from '../test/fixtures'
import Can from './Can'

const abrir = (roles: Rol[]) =>
  render(
    <Can roles={roles} serverId="A" fallback={<p>oculto</p>}>
      <p>visible</p>
    </Can>,
  )

describe('<Can>', () => {
  beforeEach(() => iniciarComoYo())

  it.each<[Rol, Rol[], boolean]>([
    ['propietario', ['propietario'], true],
    ['propietario', ['propietario', 'admin'], true],
    ['admin', ['propietario'], false],
    ['admin', ['propietario', 'admin'], true],
    ['miembro', ['propietario', 'admin'], false],
    ['miembro', ['propietario', 'admin', 'miembro'], true],
  ])('con rol %s y roles permitidos %j muestra el contenido: %s', (rol, permitidos, visible) => {
    poblarServidor('A', [['yo', rol]])
    abrir(permitidos)
    expect(screen.queryByText('visible') !== null).toBe(visible)
    expect(screen.queryByText('oculto') !== null).toBe(!visible)
  })

  it('sin pertenecer al servidor no muestra nada y usa el fallback', () => {
    poblarServidor('A', [['otra', 'propietario']])
    abrir(['propietario', 'admin', 'miembro'])
    expect(screen.getByText('oculto')).toBeInTheDocument()
  })

  it('sin fallback no pinta nada al negar', () => {
    poblarServidor('A', [['yo', 'miembro']])
    const { container } = render(<Can roles={['propietario']} serverId="A"><p>visible</p></Can>)
    expect(container).toBeEmptyDOMElement()
  })

  it('reacciona cuando cambia el rol', () => {
    poblarServidor('A', [['yo', 'miembro']])
    abrir(['admin'])
    expect(screen.getByText('oculto')).toBeInTheDocument()
    act(() => poblarServidor('A', [['yo', 'admin']]))
    expect(screen.getByText('visible')).toBeInTheDocument()
  })
})
