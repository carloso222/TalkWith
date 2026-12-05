import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { perezosa } from './rutasPerezosas'

describe('perezosa', () => {
  it('muestra un aviso accesible mientras carga y luego la pantalla', async () => {
    const Pantalla = perezosa(async () => ({ default: () => <p>Contenido listo</p> }))
    render(Pantalla())
    expect(screen.getByRole('status')).toHaveTextContent('Cargando pantalla…')
    expect(await screen.findByText('Contenido listo')).toBeInTheDocument()
  })
})
