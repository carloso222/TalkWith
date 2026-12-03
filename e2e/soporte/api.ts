/**
 * Acceso directo a la API real (Firebase Auth + Firestore) desde Node, con el SDK de Firebase
 * y la sesión de cada usuario de prueba. Las reglas de Firestore se aplican igual que en la app.
 *
 * Sirve para preparar y limpiar los datos de cada prueba y para iniciar sesión sin pasar por
 * la interfaz. Nunca simula respuestas: todo va al proyecto de Firebase de E2E_FIREBASE_*.
 */
import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, inMemoryPersistence, initializeAuth, signInWithEmailAndPassword, type User } from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore'
import { configFirebase, credenciales, unico, type Rol } from './entorno'

const sesiones = new Map<Rol, Promise<{ app: FirebaseApp; usuario: User }>>()

/** Inicia sesión por la API (una vez por proceso y rol) y devuelve su app de Firebase. */
export function sesion(rol: Rol): Promise<{ app: FirebaseApp; usuario: User }> {
  let pendiente = sesiones.get(rol)
  if (!pendiente) {
    pendiente = (async () => {
      const nombre = `e2e-${rol}`
      const app = getApps().find((a) => a.name === nombre) ?? initializeApp(configFirebase(), nombre)
      const auth = initializeAuth(app, { persistence: inMemoryPersistence })
      const { correo, contrasena } = credenciales(rol)
      const { user } = await signInWithEmailAndPassword(auth, correo, contrasena)
      return { app, usuario: user }
    })()
    sesiones.set(rol, pendiente)
  }
  return pendiente
}

/**
 * Usuario tal como lo guarda Firebase Auth en el navegador (`firebase:authUser:<apiKey>:[DEFAULT]`).
 * Lo usa auth.setup.ts para armar el storageState sin pasar por el formulario de login.
 */
export async function usuarioPersistido(rol: Rol): Promise<{ clave: string; valor: string }> {
  const { app, usuario } = await sesion(rol)
  const perfil = await getDoc(doc(getFirestore(app), 'usuarios', usuario.uid))
  if (!perfil.exists() || !perfil.data().usuario) {
    throw new Error(`El usuario de prueba «${rol}» no tiene el perfil completo. Entra una vez a la app con esa cuenta y termina /registro.`)
  }
  const apiKey = configFirebase().apiKey
  return {
    clave: `firebase:authUser:${apiKey}:[DEFAULT]`,
    valor: JSON.stringify({ ...usuario.toJSON(), appName: '[DEFAULT]' }),
  }
}

export interface ServidorPrueba {
  id: string
  nombre: string
  codigo: string
  canalGeneral: string
}

/** Crea un servidor del propietario de prueba igual que la app: servidor, membresía, canales e invitación. */
export async function crearServidor(): Promise<ServidorPrueba> {
  const { app, usuario } = await sesion('propietario')
  const db = getFirestore(app)
  const nombre = unico('E2E')
  const id = doc(collection(db, 'servidores')).id
  const codigo = unico('e2e-invitacion').toLowerCase()
  const datos = { nombre, iniciales: 'E2', color: '#6366f1' }

  const batch = writeBatch(db)
  batch.set(doc(db, 'servidores', id), {
    ...datos, descripcion: 'Creado por las pruebas e2e', propietarioUid: usuario.uid, privacidad: 'invitacion', creadoEn: serverTimestamp(),
  })
  batch.set(doc(db, 'servidores', id, 'miembros', usuario.uid), {
    uid: usuario.uid, servidorId: id, rol: 'propietario', unidoEn: serverTimestamp(), correo: usuario.email ?? '',
  })
  batch.set(doc(db, 'servidores', id, 'canales', `${id}-general`), { servidorId: id, nombre: 'general', tipo: 'texto' })
  batch.set(doc(db, 'invitaciones', codigo), {
    servidorId: id,
    invitaUid: usuario.uid,
    creadaEn: serverTimestamp(),
    expiraEn: Timestamp.fromMillis(Date.now() + 24 * 3_600_000),
    servidorNombre: datos.nombre,
    servidorIniciales: datos.iniciales,
    servidorColor: datos.color,
  })
  await batch.commit()
  return { id, nombre, codigo, canalGeneral: `${id}-general` }
}

/** El miembro de prueba entra al servidor con su invitación (rol «miembro»). */
export async function unirMiembro(servidor: ServidorPrueba): Promise<void> {
  const { app, usuario } = await sesion('miembro')
  await setDoc(doc(getFirestore(app), 'servidores', servidor.id, 'miembros', usuario.uid), {
    uid: usuario.uid,
    servidorId: servidor.id,
    rol: 'miembro',
    unidoEn: serverTimestamp(),
    correo: usuario.email ?? '',
    codigoInvitacion: servidor.codigo,
  })
}

/** Nombres de los canales que hay en Firestore (para comprobar que el CRUD sí llegó a la API). */
export async function nombresCanales(servidorId: string): Promise<string[]> {
  const { app } = await sesion('propietario')
  const snap = await getDocs(collection(getFirestore(app), 'servidores', servidorId, 'canales'))
  return snap.docs.map((d) => String(d.data().nombre))
}

/**
 * Borra todo lo que creó la prueba: canales, miembros, invitación y el servidor (con su lápida,
 * como exigen las reglas). Solo la membresía del propietario queda huérfana, porque las reglas
 * no dejan que nadie la borre; sin el servidor nadie puede leerla.
 */
export async function eliminarServidor(servidor: ServidorPrueba): Promise<void> {
  const { app, usuario } = await sesion('propietario')
  const db = getFirestore(app)
  if (!(await getDoc(doc(db, 'servidores', servidor.id)).catch(() => null))?.exists()) return

  const canales = await getDocs(collection(db, 'servidores', servidor.id, 'canales'))
  await Promise.all(canales.docs.map((d) => deleteDoc(d.ref)))
  const miembros = await getDocs(collection(db, 'servidores', servidor.id, 'miembros'))
  await Promise.all(miembros.docs.filter((d) => d.id !== usuario.uid).map((d) => deleteDoc(d.ref)))
  await deleteDoc(doc(db, 'invitaciones', servidor.codigo)).catch(() => undefined)

  const batch = writeBatch(db)
  batch.delete(doc(db, 'servidores', servidor.id))
  batch.set(doc(db, 'servidoresEliminados', servidor.id), { eliminadoEn: serverTimestamp() })
  await batch.commit()
}

/** Cierra las conexiones de Firebase para que el proceso de Node pueda terminar. */
export async function cerrarSesiones(): Promise<void> {
  for (const [rol, pendiente] of sesiones) {
    const { app } = await pendiente.catch(() => ({ app: null }))
    if (app) {
      await getAuth(app).signOut().catch(() => undefined)
      await deleteApp(app).catch(() => undefined)
    }
    sesiones.delete(rol)
  }
}
