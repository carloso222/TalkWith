import { crearServidor } from './app.js'
import { crearAlmacenamiento } from './almacenamiento.js'
import { iniciarFirebase } from './firebase.js'

const puerto = Number(process.env.PORT) || 3000
// dominios del frontend que pueden conectarse, separados por coma
const origenes = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

const firebase = iniciarFirebase(process.env)
// grabaciones en supabase (TW 19); sin llaves el resto del servidor funciona igual
const almacenamiento = crearAlmacenamiento(process.env)
if (!almacenamiento) console.warn('sin SUPABASE_URL o SUPABASE_SERVICE_KEY: las grabaciones no se guardaran')
const { http } = crearServidor({ origenes, ...firebase, almacenamiento })

http.listen(puerto, () => {
  console.log(`servidor de talkwith en el puerto ${puerto}`)
  console.log(`acepta conexiones de: ${origenes.join(', ')}`)
})
