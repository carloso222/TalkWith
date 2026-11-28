import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/firebase', () => ({ db: {}, auth: {} }))

import { userService } from '../services/userService'
import { useAuthStore } from './authStore'
import { useDatosStore } from './datosStore'
import { usePresenciaStore } from './presenciaStore'

const perfil = (uid: string, estado: 'en-linea' | 'ausente' | 'desconectado') => ({ uid, nombre: uid, usuario: uid, iniciales: 'XX', color: '#fff', estado })

describe('presencia (TW 10)', () => {
  beforeEach(() => {
    usePresenciaStore.getState().limpiar()
    useDatosStore.getState().limpiar()
    useAuthStore.setState({ usuario: null })
  })

  it('poner lo mismo no avisa a nadie', () => {
    const avisos = vi.fn()
    const quitar = usePresenciaStore.subscribe(avisos)
    usePresenciaStore.getState().poner({ ana: true })
    usePresenciaStore.getState().poner({ ana: true })
    usePresenciaStore.getState().poner({ ana: false })
    quitar()
    expect(avisos).toHaveBeenCalledTimes(2)
  })

  it('userService usa la presencia real y respeta «ausente»', () => {
    const d = useDatosStore.getState()
    d.ponerPerfil('ana', perfil('ana', 'en-linea'))
    d.ponerPerfil('beto', perfil('beto', 'ausente'))
    d.ponerPerfil('caro', perfil('caro', 'desconectado'))
    d.ponerPerfil('dani', perfil('dani', 'en-linea'))

    usePresenciaStore.getState().poner({ ana: false, beto: true, caro: true })
    expect(userService.find('ana')?.estado).toBe('desconectado')
    expect(userService.find('beto')?.estado).toBe('ausente')
    expect(userService.find('caro')?.estado).toBe('en-linea')
    // sin dato del servidor se queda el del perfil
    expect(userService.find('dani')?.estado).toBe('en-linea')
  })

  it('cambiar la presencia no sube la versión de la caché (no se vuelven a pedir datos)', () => {
    const antes = useDatosStore.getState().version
    usePresenciaStore.getState().poner({ ana: true })
    expect(useDatosStore.getState().version).toBe(antes)
  })
})
