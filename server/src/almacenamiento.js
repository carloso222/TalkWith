import { createClient } from '@supabase/supabase-js'

// bucket privado de supabase donde viven los audios (TW 19)
export const BUCKET = 'grabaciones'

/**
 * Solo el origen del proyecto: el panel de Supabase también muestra la dirección de la API de datos
 * (https://xxxx.supabase.co/rest/v1/), y con esa ruta extra storage responde «Invalid path».
 */
export function urlDelProyecto(valor) {
  const texto = valor?.trim()
  if (!texto) return null
  try {
    return new URL(texto).origin
  } catch {
    return null
  }
}

/**
 * Archivos de las grabaciones en Supabase Storage. El navegador nunca recibe la llave:
 * el servidor revisa permisos con firebase y solo entrega enlaces firmados de corta duracion.
 * Regresa null si faltan SUPABASE_URL o SUPABASE_SERVICE_KEY (el resto del servidor sigue).
 */
export function crearAlmacenamiento(env) {
  const url = urlDelProyecto(env.SUPABASE_URL)
  const llave = env.SUPABASE_SERVICE_KEY?.trim()
  if (!url || !llave) return null
  const bucket = createClient(url, llave, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from(BUCKET)

  return {
    // enlace para que quien grabo suba el archivo una sola vez (no puede sobrescribir otro)
    urlSubida: async (ruta) => {
      const { data, error } = await bucket.createSignedUploadUrl(ruta)
      if (error) throw error
      return data.signedUrl
    },
    // enlace temporal para escuchar o descargar; con nombre se descarga con ese nombre
    urlDescarga: async (ruta, segundos, nombre) => {
      const { data, error } = await bucket.createSignedUrl(ruta, segundos, nombre ? { download: nombre } : undefined)
      if (error) throw error
      return data.signedUrl
    },
    // tamano real del archivo subido, o null si no existe
    tamano: async (ruta) => {
      const corte = ruta.lastIndexOf('/')
      const { data, error } = await bucket.list(ruta.slice(0, corte), { search: ruta.slice(corte + 1), limit: 1 })
      if (error) throw error
      const archivo = data?.find((a) => a.name === ruta.slice(corte + 1))
      return archivo ? Number(archivo.metadata?.size ?? 0) : null
    },
  }
}
