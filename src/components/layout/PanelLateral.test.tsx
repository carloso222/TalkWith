import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { useMenuMovilStore } from '../../store/menuMovilStore'
import BotonMenu from './BotonMenu'
import PanelLateral from './PanelLateral'

function montar() {
  render(
    <MemoryRouter initialEntries={['/a']}>
      <BotonMenu />
      <PanelLateral>
        <Link to="/b">Ir a B</Link>
      </PanelLateral>
      <Routes>
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  )
  return screen.getByRole('button', { name: 'Abrir menú de navegación' })
}

describe('PanelLateral (drawer móvil)', () => {
  beforeEach(() => act(() => useMenuMovilStore.setState({ abierto: false })))

  it('el botón alterna aria-expanded y apunta al panel', async () => {
    const boton = montar()
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(boton).toHaveAttribute('aria-controls', 'panel-lateral')
    await userEvent.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('panel-lateral')).toHaveFocus()
  })

  it('Escape lo cierra y devuelve el foco al botón', async () => {
    const boton = montar()
    await userEvent.click(boton)
    await userEvent.keyboard('{Escape}')
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(boton).toHaveFocus()
  })

  it('tocar el fondo lo cierra', async () => {
    const boton = montar()
    await userEvent.click(boton)
    await userEvent.click(screen.getByTestId('fondo-menu'))
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(boton).toHaveFocus()
  })

  it('navegar lo cierra', async () => {
    const boton = montar()
    await userEvent.click(boton)
    await userEvent.click(screen.getByRole('link', { name: 'Ir a B' }))
    expect(boton).toHaveAttribute('aria-expanded', 'false')
  })
})
