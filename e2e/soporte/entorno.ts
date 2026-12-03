/**
 * Variables de entorno de las pruebas e2e (ver .env.e2e.example).
 * Se leen al usarse, para que un error diga exactamente qué variable falta.
 */
function requerida(nombre: string): string {
  const valor = process.env[nombre]?.trim()
  if (!valor) throw new Error(`Falta la variable ${nombre}. Copia .env.e2e.example como .env.e2e y llénala.`)
  return valor
}

export type Rol = 'propietario' | 'miembro'

export function credenciales(rol: Rol): { correo: string; contrasena: string } {
  const prefijo = rol === 'propietario' ? 'E2E_PROPIETARIO' : 'E2E_MIEMBRO'
  return { correo: requerida(`${prefijo}_CORREO`), contrasena: requerida(`${prefijo}_CONTRASENA`) }
}

export function configFirebase() {
  return {
    apiKey: requerida('E2E_FIREBASE_API_KEY'),
    authDomain: requerida('E2E_FIREBASE_AUTH_DOMAIN'),
    projectId: requerida('E2E_FIREBASE_PROJECT_ID'),
    storageBucket: requerida('E2E_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: requerida('E2E_FIREBASE_MESSAGING_SENDER_ID'),
    appId: requerida('E2E_FIREBASE_APP_ID'),
  }
}

/** Archivo de storageState de cada rol (lo genera auth.setup.ts; está en .gitignore). */
export const SESION: Record<Rol, string> = {
  propietario: 'e2e/.auth/propietario.json',
  miembro: 'e2e/.auth/miembro.json',
}

/** Nombre único para los datos de cada prueba, así pueden correr varias veces y en paralelo. */
export function unico(prefijo: string): string {
  return `${prefijo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}
