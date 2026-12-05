import { describe, expect, it } from 'vitest'
import { hayErrores, REGLAS, validarAcceso, validarCanal, validarImagen, validarRegistro, validarServidor } from './validaciones'

const MB = 1024 * 1024

describe('validarAcceso', () => {
  it('acepta un correo y una contraseña al entrar', () => {
    expect(validarAcceso({ correo: 'ana@correo.com', contrasena: 'x' }, 'entrar')).toEqual({})
  })

  it('marca por campo el correo inválido y la contraseña vacía', () => {
    const errores = validarAcceso({ correo: 'no-es-correo', contrasena: '' }, 'entrar')
    expect(errores.correo).toBe('Ese correo no es válido.')
    expect(errores.contrasena).toBe('Escribe tu contraseña.')
    expect(hayErrores(errores)).toBe(true)
  })

  it('al crear cuenta exige contraseña segura y confirmación igual', () => {
    expect(validarAcceso({ correo: 'ana@correo.com', contrasena: 'corta1', confirmar: 'corta1' }, 'crear').contrasena).toMatch(/Mínimo 8/)
    expect(validarAcceso({ correo: 'ana@correo.com', contrasena: 'solo letras', confirmar: 'solo letras' }, 'crear').contrasena).toBe('Usa letras y números.')
    expect(validarAcceso({ correo: 'ana@correo.com', contrasena: 'segura123', confirmar: 'otra1234' }, 'crear').confirmar).toBe('Las contraseñas no coinciden.')
    expect(validarAcceso({ correo: 'ana@correo.com', contrasena: 'segura123', confirmar: 'segura123' }, 'crear')).toEqual({})
  })
})

describe('validarCanal', () => {
  const base = { nombre: 'general', tipo: 'texto' as const, descripcion: '', privado: false }

  it('acepta un canal de texto válido', () => {
    expect(validarCanal(base)).toEqual({})
  })

  it('rechaza nombre vacío, con mayúsculas y descripción larga', () => {
    expect(validarCanal({ ...base, nombre: '  ' }).nombre).toBe('El canal necesita un nombre.')
    expect(validarCanal({ ...base, nombre: 'General' }).nombre).toBe('Solo minúsculas, números y guiones.')
    expect(validarCanal({ ...base, descripcion: 'x'.repeat(REGLAS.canalDescripcionMax + 1) }).descripcion).toMatch(/Máximo/)
  })

  it('un canal privado necesita al menos un rol', () => {
    expect(validarCanal({ ...base, privado: true }).roles).toBeDefined()
    expect(validarCanal({ ...base, privado: true }, ['admin']).roles).toBeUndefined()
  })
})

describe('validarServidor y validarRegistro', () => {
  it('el servidor pide un nombre de al menos 3 caracteres', () => {
    expect(validarServidor({ nombre: 'ab', descripcion: '', privacidad: 'invitacion' }).nombre).toMatch(/Mínimo 3/)
    expect(validarServidor({ nombre: 'Estudio', descripcion: '', privacidad: 'invitacion' })).toEqual({})
  })

  it('el registro exige aceptar ambas casillas y un usuario válido', () => {
    const malo = validarRegistro({ nombre: 'Ana', usuario: '@Ana!', terminos: true, grabacion: false })
    expect(malo.usuario).toBe('Solo letras minúsculas, números y puntos.')
    expect(malo.casillas).toBeDefined()
    expect(validarRegistro({ nombre: 'Ana', usuario: '@ana.o', terminos: true, grabacion: true })).toEqual({})
  })
})

describe('validarImagen', () => {
  it('rechaza un tipo que no es png ni jpeg', () => {
    expect(validarImagen({ type: 'image/gif', size: 1000 })).toBe('tipo')
    expect(validarImagen({ type: 'application/pdf', size: 1000 })).toBe('tipo')
  })

  it('rechaza una imagen de más de 5 MB', () => {
    expect(validarImagen({ type: 'image/png', size: 5 * MB + 1 })).toBe('tamano')
  })

  it('acepta png y jpeg de hasta 5 MB', () => {
    expect(validarImagen({ type: 'image/png', size: 1000 })).toBeNull()
    expect(validarImagen({ type: 'image/jpeg', size: 5 * MB })).toBeNull()
  })
})
