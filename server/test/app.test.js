import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, test } from 'node:test'
import { io as conectar } from 'socket.io-client'
import { crearServidor } from '../src/app.js'
import { duracionTexto } from '../src/firebase.js'
import { urlDelProyecto } from '../src/almacenamiento.js'

// firebase falso: el token "ok-ana" es valido y pertenece a "ana"
const verificarToken = async (token) => {
  if (!token.startsWith('ok-')) throw new Error('token malo')
  return token.slice(3)
}
// "intruso" no es miembro de nada y "texto" no es canal de voz
const puedeVerServidor = async (uid) => uid !== 'intruso'
const puedeEntrarCanal = async (uid, servidorId, canalId) => uid !== 'intruso' && canalId !== 'texto'
// y solo se escribe en canales de texto
const puedeEscribirCanal = async (uid, servidorId, canalId) => uid !== 'intruso' && canalId.startsWith('texto')

// mensajes guardados por el servidor falso (la hora avanza de uno en uno para ver el orden)
let guardados = []
let reloj = 1000
// "dueno" es propietario del servidor: puede borrar mensajes ajenos
const mensajes = {
  guardar: async (m) => {
    guardados.push(m)
    return { mensajeId: `m${guardados.length}`, creadoMs: ++reloj }
  },
  editar: async ({ mensajeId, uid, contenido }) => {
    const m = guardados[Number(mensajeId.slice(1)) - 1]
    if (!m || m.borrado) return { error: 'no-existe' }
    if (m.autorUid !== uid) return { error: 'sin-permiso' }
    m.contenido = contenido
    return { editadoMs: ++reloj }
  },
  borrar: async ({ mensajeId, uid }) => {
    const m = guardados[Number(mensajeId.slice(1)) - 1]
    if (!m || m.borrado) return { error: 'no-existe' }
    if (m.autorUid !== uid && uid !== 'dueno') return { error: 'sin-permiso' }
    m.borrado = true
    return {}
  },
}

// participante sin el numero de conexion, que cambia en cada prueba
const sinConexion = ({ conexion: _conexion, ...resto }) => resto

let llamadas
let contador = 0
const sesiones = {
  crear: async (servidorId, canalId, uid) => {
    llamadas.push(['crear', servidorId, canalId, uid])
    return `sesion-${++contador}`
  },
  agregar: async (servidorId, sesionId, uid) => llamadas.push(['agregar', sesionId, uid]),
  cerrar: async (servidorId, sesionId) => llamadas.push(['cerrar', sesionId]),
  consentimiento: async (servidorId, sesionId, uid, estado) => llamadas.push(['consentimiento', sesionId, uid, estado]),
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

// supabase y metadatos falsos para las grabaciones (TW 19)
let subidos = new Map()
let metadatos = []
const almacenamiento = {
  urlSubida: async (ruta) => `https://supabase.test/subir/${ruta}?token=t`,
  urlDescarga: async (ruta, segundos) => `https://supabase.test/bajar/${ruta}?expira=${segundos}`,
  tamano: async (ruta) => subidos.get(ruta) ?? null,
}
const grabaciones = {
  guardar: async (m) => metadatos.push(m),
  buscar: async (servidorId, sesionId, grabacionId) => {
    const m = metadatos.find((x) => x.servidorId === servidorId && x.sesionId === sesionId && x.grabacionId === grabacionId)
    return m ? { ruta: m.ruta } : null
  },
}

// miembros de cada servidor para la presencia (TW 10)
const miembrosDe = async (servidorId) => (servidorId === 's-pres' ? ['pres-ana', 'pres-beto', 'pres-caro', 'pres-dani'] : [])

let servidor
let url
const abiertos = []

function cliente(token, opciones = {}) {
  const socket = conectar(url, { auth: token === undefined ? {} : { token }, reconnection: false, forceNew: true, ...opciones })
  abiertos.push(socket)
  return socket
}

const conectado = (socket) =>
  new Promise((resolve, reject) => {
    socket.once('connect', resolve)
    socket.once('connect_error', reject)
  })

const pedir = (socket, evento, datos) => new Promise((resolve) => socket.emit(evento, datos, resolve))

const siguiente = (socket, evento, cumple = () => true) =>
  new Promise((resolve) => {
    const revisar = (datos) => {
      if (!cumple(datos)) return
      socket.off(evento, revisar)
      resolve(datos)
    }
    socket.on(evento, revisar)
  })

before(async () => {
  servidor = crearServidor({
    origenes: ['http://localhost:5173'],
    verificarToken,
    puedeVerServidor,
    puedeEntrarCanal,
    puedeEscribirCanal,
    sesiones,
    mensajes,
    miembrosDe,
    grabaciones,
    almacenamiento,
    esperaReconexion: 150,
    esperaCerrarSesion: 100,
    esperaPresencia: 100,
  })
  await new Promise((r) => servidor.http.listen(0, r))
  url = `http://localhost:${servidor.http.address().port}`
})

beforeEach(() => {
  llamadas = []
  guardados = []
  subidos = new Map()
  metadatos = []
  while (abiertos.length) abiertos.pop().disconnect()
})

after(() => {
  while (abiertos.length) abiertos.pop().disconnect()
  servidor.cerrar()
})

describe('autenticacion', () => {
  test('rechaza a quien no manda token', async () => {
    await assert.rejects(conectado(cliente(undefined)), { message: 'sin-token' })
  })

  test('rechaza un token invalido', async () => {
    await assert.rejects(conectado(cliente('falso')), { message: 'token-invalido' })
  })

  test('acepta un token valido', async () => {
    const socket = cliente('ok-ana')
    await conectado(socket)
    assert.equal(socket.connected, true)
  })

  test('la ruta de salud responde', async () => {
    const respuesta = await fetch(`${url}/salud`)
    assert.deepEqual(await respuesta.json(), { ok: true })
  })
})

describe('salas de voz', () => {
  test('la primera persona abre la sesion y recibe la lista', async () => {
    const ana = cliente('ok-ana')
    await conectado(ana)
    const r = await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-a' })
    assert.equal(r.ok, true)
    assert.match(r.sesionId, /^sesion-/)
    assert.deepEqual(r.participantes.map(sinConexion), [{ uid: 'ana', silenciado: false, hablando: false, reconectando: false }])
    assert.equal(r.participantes[0].conexion, r.conexion)
    assert.deepEqual(llamadas.filter((l) => l[0] === 'crear'), [['crear', 's1', 'voz-a', 'ana']])
  })

  test('no deja entrar sin permiso ni a un canal de texto', async () => {
    const intruso = cliente('ok-intruso')
    await conectado(intruso)
    assert.deepEqual(await pedir(intruso, 'sala:unirse', { servidorId: 's1', canalId: 'voz-b' }), { ok: false, error: 'sin-permiso' })
    const ana = cliente('ok-ana')
    await conectado(ana)
    assert.deepEqual(await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'texto' }), { ok: false, error: 'sin-permiso' })
    assert.deepEqual(await pedir(ana, 'sala:unirse', { servidorId: '../x', canalId: 'voz' }), { ok: false, error: 'datos-invalidos' })
  })

  test('la segunda persona usa la misma sesion y todos ven la lista', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    const primera = await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-c' })
    const aviso = siguiente(ana, 'sala:participantes', (d) => d.participantes.length === 2)
    const r = await pedir(beto, 'sala:unirse', { servidorId: 's1', canalId: 'voz-c' })
    assert.equal(r.sesionId, primera.sesionId)
    assert.deepEqual((await aviso).participantes.map((p) => p.uid), ['ana', 'beto'])
    await esperar(20)
    assert.deepEqual(llamadas.filter((l) => l[0] === 'agregar'), [['agregar', primera.sesionId, 'beto']])
  })

  test('el silencio y el estado de hablando llegan a los demas', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-d' })
    await pedir(beto, 'sala:unirse', { servidorId: 's1', canalId: 'voz-d' })
    const aviso = siguiente(beto, 'sala:participantes', (d) => d.participantes.some((p) => p.uid === 'ana' && p.silenciado))
    ana.emit('sala:estado', { silenciado: true, hablando: true })
    const ana2 = (await aviso).participantes.find((p) => p.uid === 'ana')
    // silenciado nunca cuenta como hablando
    assert.deepEqual(sinConexion(ana2), { uid: 'ana', silenciado: true, hablando: false, reconectando: false })
  })

  test('salir avisa a los demas y la sesion se cierra cuando la sala queda vacia', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    const { sesionId } = await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-e' })
    await pedir(beto, 'sala:unirse', { servidorId: 's1', canalId: 'voz-e' })
    const aviso = siguiente(ana, 'sala:participantes', (d) => d.participantes.length === 1)
    await pedir(beto, 'sala:salir')
    assert.deepEqual((await aviso).participantes.map((p) => p.uid), ['ana'])
    await pedir(ana, 'sala:salir')
    await esperar(160)
    assert.deepEqual(llamadas.filter((l) => l[1] === sesionId && l[0] === 'cerrar'), [['cerrar', sesionId]])
  })

  test('si alguien entra antes de que cierre, sigue la misma sesion', async () => {
    const ana = cliente('ok-ana')
    await conectado(ana)
    const primera = await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-f' })
    await pedir(ana, 'sala:salir')
    const r = await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-f' })
    assert.equal(r.sesionId, primera.sesionId)
    await esperar(160)
    assert.equal(llamadas.some((l) => l[0] === 'cerrar' && l[1] === primera.sesionId), false)
    assert.equal(llamadas.filter((l) => l[0] === 'crear' && l[2] === 'voz-f').length, 1)
  })
})

describe('grabacion con consentimiento (TW 20)', () => {
  // ana, beto y caro en la misma sala
  async function sala(canalId, uids = ['ana', 'beto', 'caro']) {
    const socks = uids.map((u) => cliente(`ok-${u}`))
    await Promise.all(socks.map(conectado))
    for (const s of socks) await pedir(s, 'sala:unirse', { servidorId: 's1', canalId })
    return socks
  }
  const estadoDe = (s, cumple) => siguiente(s, 'grabacion:estado', cumple)

  test('pedir grabar: quien pide queda aceptado y a todos les llega la solicitud', async () => {
    const [ana, beto, caro] = await sala('voz-g1')
    const llegaBeto = estadoDe(beto)
    const llegaCaro = estadoDe(caro)
    const r = await pedir(ana, 'grabacion:solicitar')
    assert.equal(r.ok, true)
    for (const aviso of [await llegaBeto, await llegaCaro]) {
      assert.equal(aviso.grabacion.fase, 'solicitada')
      assert.equal(aviso.grabacion.solicitante, 'ana')
      assert.deepEqual(aviso.grabacion.estados, { ana: 'aceptado', beto: 'pendiente', caro: 'pendiente' })
    }
  })

  test('solo empieza cuando todas las personas aceptan, y todos ven "grabando" con la misma hora', async () => {
    const [ana, beto, caro] = await sala('voz-g2')
    const { grabacion } = await pedir(ana, 'grabacion:solicitar')
    const aunNo = estadoDe(ana, (d) => d.grabacion?.estados.beto === 'aceptado')
    await pedir(beto, 'grabacion:responder', { id: grabacion.id, acepta: true })
    assert.equal((await aunNo).grabacion.fase, 'solicitada')

    const avisos = [ana, beto, caro].map((s) => estadoDe(s, (d) => d.grabacion?.fase === 'grabando'))
    await pedir(caro, 'grabacion:responder', { id: grabacion.id, acepta: true })
    const recibidos = await Promise.all(avisos)
    assert.equal(new Set(recibidos.map((d) => d.grabacion.inicio)).size, 1)
    assert.ok(recibidos[0].grabacion.inicio > 0)
    await esperar(20)
    const consentimientos = llamadas.filter((l) => l[0] === 'consentimiento').map((l) => [l[2], l[3]])
    assert.deepEqual(consentimientos, [['ana', 'aceptado'], ['beto', 'aceptado'], ['caro', 'aceptado']])
  })

  test('si alguien rechaza, se cancela para todos y se dice quién', async () => {
    const [ana, beto, caro] = await sala('voz-g3')
    const { grabacion } = await pedir(ana, 'grabacion:solicitar')
    const aviso = estadoDe(caro, (d) => d.grabacion === null)
    await pedir(beto, 'grabacion:responder', { id: grabacion.id, acepta: false })
    assert.deepEqual(await aviso, { servidorId: 's1', canalId: 'voz-g3', grabacion: null, motivo: 'rechazada', por: 'beto' })
    // ya no se puede aceptar esa solicitud
    assert.deepEqual(await pedir(caro, 'grabacion:responder', { id: grabacion.id, acepta: true }), { ok: false, error: 'sin-solicitud' })
  })

  test('cualquiera en la llamada puede detenerla y termina para todos', async () => {
    const [ana, beto] = await sala('voz-g4', ['ana', 'beto'])
    const { grabacion } = await pedir(ana, 'grabacion:solicitar')
    const grabando = estadoDe(ana, (d) => d.grabacion?.fase === 'grabando')
    await pedir(beto, 'grabacion:responder', { id: grabacion.id, acepta: true })
    await grabando
    const fin = estadoDe(ana, (d) => d.grabacion === null)
    assert.deepEqual(await pedir(beto, 'grabacion:detener'), { ok: true })
    // trae el nombre del archivo grabado para que quien la pidio lo suba (TW 19)
    const { archivo, ...resto } = await fin
    assert.deepEqual(resto, { servidorId: 's1', canalId: 'voz-g4', grabacion: null, motivo: 'detenida', por: 'beto' })
    assert.match(archivo, /^[0-9a-f-]{36}$/)
  })

  test('si sale quien la pidió, termina para todos', async () => {
    const [ana, beto] = await sala('voz-g5', ['ana', 'beto'])
    const { grabacion } = await pedir(ana, 'grabacion:solicitar')
    await pedir(beto, 'grabacion:responder', { id: grabacion.id, acepta: true })
    const fin = estadoDe(beto, (d) => d.grabacion === null)
    await pedir(ana, 'sala:salir')
    assert.equal((await fin).motivo, 'salio')
  })

  test('si entra alguien nuevo mientras se graba, se detiene (no dio su consentimiento)', async () => {
    const [ana, beto] = await sala('voz-g6', ['ana', 'beto'])
    const { grabacion } = await pedir(ana, 'grabacion:solicitar')
    await pedir(beto, 'grabacion:responder', { id: grabacion.id, acepta: true })
    const fin = estadoDe(ana, (d) => d.grabacion === null)
    const caro = cliente('ok-caro')
    await conectado(caro)
    const r = await pedir(caro, 'sala:unirse', { servidorId: 's1', canalId: 'voz-g6' })
    const { archivo, ...resto } = await fin
    assert.deepEqual(resto, { servidorId: 's1', canalId: 'voz-g6', grabacion: null, motivo: 'nuevo-participante', por: 'caro' })
    assert.equal(typeof archivo, 'string')
    assert.equal(r.grabacion, null)
  })

  test('si entra alguien mientras se pide, también tiene que responder', async () => {
    const [ana] = await sala('voz-g7', ['ana', 'beto'])
    await pedir(ana, 'grabacion:solicitar')
    const caro = cliente('ok-caro')
    await conectado(caro)
    const r = await pedir(caro, 'sala:unirse', { servidorId: 's1', canalId: 'voz-g7' })
    assert.deepEqual(r.grabacion.estados, { ana: 'aceptado', beto: 'pendiente', caro: 'pendiente' })
  })

  test('si sale alguien que no había respondido, ya no se le espera', async () => {
    const [ana, beto, caro] = await sala('voz-g8')
    const { grabacion } = await pedir(ana, 'grabacion:solicitar')
    await pedir(beto, 'grabacion:responder', { id: grabacion.id, acepta: true })
    const grabando = estadoDe(ana, (d) => d.grabacion?.fase === 'grabando')
    await pedir(caro, 'sala:salir')
    assert.deepEqual((await grabando).grabacion.estados, { ana: 'aceptado', beto: 'aceptado' })
  })

  test('quien pidió puede cancelar; nadie más', async () => {
    const [ana, beto] = await sala('voz-g9', ['ana', 'beto'])
    await pedir(ana, 'grabacion:solicitar')
    assert.deepEqual(await pedir(beto, 'grabacion:cancelar'), { ok: false, error: 'sin-solicitud' })
    const fin = estadoDe(beto, (d) => d.grabacion === null)
    assert.deepEqual(await pedir(ana, 'grabacion:cancelar'), { ok: true })
    assert.equal((await fin).motivo, 'cancelada')
  })

  test('no se puede pedir dos veces ni fuera de una sala; solo, empieza de inmediato', async () => {
    const [ana, beto] = await sala('voz-g10', ['ana', 'beto'])
    await pedir(ana, 'grabacion:solicitar')
    assert.deepEqual(await pedir(beto, 'grabacion:solicitar'), { ok: false, error: 'grabacion-en-curso' })
    const fuera = cliente('ok-dani')
    await conectado(fuera)
    assert.deepEqual(await pedir(fuera, 'grabacion:solicitar'), { ok: false, error: 'sin-sala' })
    const [solo] = await sala('voz-g11', ['eva'])
    assert.equal((await pedir(solo, 'grabacion:solicitar')).grabacion.fase, 'grabando')
  })
})

describe('reconexion', () => {
  test('una caida corta deja a la persona como reconectando y al volver sigue en la sala', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-g' })
    await pedir(beto, 'sala:unirse', { servidorId: 's1', canalId: 'voz-g' })

    const cayo = siguiente(ana, 'sala:participantes', (d) => d.participantes.some((p) => p.uid === 'beto' && p.reconectando))
    beto.disconnect()
    await cayo

    const beto2 = cliente('ok-beto')
    await conectado(beto2)
    const antes = servidor.salas.get('s1/voz-g').personas.get('beto').conexion
    const r = await pedir(beto2, 'sala:unirse', { servidorId: 's1', canalId: 'voz-g' })
    assert.deepEqual(sinConexion(r.participantes.find((p) => p.uid === 'beto')), { uid: 'beto', silenciado: false, hablando: false, reconectando: false })
    // al volver cambia su conexion para que los demas rehagan el audio
    assert.notEqual(r.conexion, antes)
    await esperar(200)
    assert.equal(servidor.salas.get('s1/voz-g').personas.has('beto'), true)
  })

  test('si no vuelve a tiempo sale de la sala', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-h' })
    await pedir(beto, 'sala:unirse', { servidorId: 's1', canalId: 'voz-h' })
    const salio = siguiente(ana, 'sala:participantes', (d) => d.participantes.length === 1)
    beto.disconnect()
    assert.deepEqual((await salio).participantes.map((p) => p.uid), ['ana'])
  })
})

describe('llamadas del servidor', () => {
  test('la barra de canales recibe quien esta en cada canal de voz', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    const vista = await pedir(beto, 'servidor:ver', { servidorId: 's2' })
    assert.deepEqual(vista, { ok: true, llamadas: {}, presencia: {} })
    const aviso = siguiente(beto, 'servidor:llamadas', (d) => d.llamadas['voz-i'])
    await pedir(ana, 'sala:unirse', { servidorId: 's2', canalId: 'voz-i' })
    assert.deepEqual((await aviso).llamadas['voz-i'].map((p) => p.uid), ['ana'])
  })

  test('no deja ver un servidor ajeno', async () => {
    const intruso = cliente('ok-intruso')
    await conectado(intruso)
    assert.deepEqual(await pedir(intruso, 'servidor:ver', { servidorId: 's2' }), { ok: false, error: 'sin-permiso' })
  })
})

describe('senalizacion webrtc (TW 13)', () => {
  test('pasa la oferta solo a la persona indicada de la misma sala', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    const caro = cliente('ok-caro')
    await Promise.all([conectado(ana), conectado(beto), conectado(caro)])
    const ra = await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-r' })
    await pedir(beto, 'sala:unirse', { servidorId: 's1', canalId: 'voz-r' })
    await pedir(caro, 'sala:unirse', { servidorId: 's1', canalId: 'voz-r' })

    let caroRecibio = false
    caro.on('rtc:senal', () => (caroRecibio = true))
    const llega = siguiente(beto, 'rtc:senal')
    ana.emit('rtc:senal', { para: 'beto', datos: { tipo: 'oferta', sdp: { type: 'offer', sdp: 'v=0' } } })
    assert.deepEqual(await llega, { de: 'ana', conexion: ra.conexion, datos: { tipo: 'oferta', sdp: { type: 'offer', sdp: 'v=0' } } })
    await esperar(30)
    assert.equal(caroRecibio, false)
  })

  test('no pasa senales a otra sala, a uno mismo, de tipo raro o muy grandes', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    await pedir(ana, 'sala:unirse', { servidorId: 's1', canalId: 'voz-s' })
    await pedir(beto, 'sala:unirse', { servidorId: 's1', canalId: 'voz-t' })
    let recibidas = 0
    beto.on('rtc:senal', () => recibidas++)
    ana.on('rtc:senal', () => recibidas++)
    ana.emit('rtc:senal', { para: 'beto', datos: { tipo: 'oferta', sdp: {} } })
    ana.emit('rtc:senal', { para: 'ana', datos: { tipo: 'oferta', sdp: {} } })
    await pedir(beto, 'sala:unirse', { servidorId: 's1', canalId: 'voz-s' })
    ana.emit('rtc:senal', { para: 'beto', datos: { tipo: 'virus' } })
    ana.emit('rtc:senal', { para: 'beto', datos: { tipo: 'candidato', candidato: 'x'.repeat(30000) } })
    await esperar(50)
    assert.equal(recibidas, 0)
  })
})

describe('mensajes de texto (TW 09)', () => {
  test('dos clientes reciben el mensaje y se guarda una vez', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    assert.deepEqual(await pedir(ana, 'canal:entrar', { servidorId: 's1', canalId: 'texto-a' }), { ok: true })
    await pedir(beto, 'canal:entrar', { servidorId: 's1', canalId: 'texto-a' })

    const llegaAna = siguiente(ana, 'mensaje:nuevo')
    const llegaBeto = siguiente(beto, 'mensaje:nuevo')
    const r = await pedir(ana, 'mensaje:enviar', { servidorId: 's1', canalId: 'texto-a', contenido: '  hola equipo  ' })
    assert.equal(r.ok, true)
    const esperado = { mensajeId: 'm1', servidorId: 's1', canalId: 'texto-a', autorUid: 'ana', contenido: 'hola equipo', creadoMs: r.mensaje.creadoMs }
    assert.deepEqual(r.mensaje, esperado)
    assert.deepEqual(await llegaAna, esperado)
    assert.deepEqual(await llegaBeto, esperado)
    assert.deepEqual(guardados, [{ servidorId: 's1', canalId: 'texto-a', autorUid: 'ana', contenido: 'hola equipo' }])
  })

  test('los mensajes llegan en el orden en que se mandaron', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    await pedir(beto, 'canal:entrar', { servidorId: 's1', canalId: 'texto-b' })
    const recibidos = []
    beto.on('mensaje:nuevo', (m) => recibidos.push(m))
    for (const contenido of ['uno', 'dos', 'tres']) await pedir(ana, 'mensaje:enviar', { servidorId: 's1', canalId: 'texto-b', contenido })
    await esperar(30)
    assert.deepEqual(recibidos.map((m) => m.contenido), ['uno', 'dos', 'tres'])
    assert.ok(recibidos[0].creadoMs < recibidos[1].creadoMs && recibidos[1].creadoMs < recibidos[2].creadoMs)
  })

  test('solo llega a quien esta en ese canal', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    await pedir(beto, 'canal:entrar', { servidorId: 's1', canalId: 'texto-otro' })
    let llego = false
    beto.on('mensaje:nuevo', () => (llego = true))
    await pedir(ana, 'mensaje:enviar', { servidorId: 's1', canalId: 'texto-c', contenido: 'hola' })
    await esperar(30)
    assert.equal(llego, false)
  })

  test('rechaza mensajes vacios, muy largos, sin permiso o en canales de voz', async () => {
    const ana = cliente('ok-ana')
    const intruso = cliente('ok-intruso')
    await Promise.all([conectado(ana), conectado(intruso)])
    const enviar = (s, datos) => pedir(s, 'mensaje:enviar', { servidorId: 's1', canalId: 'texto-d', ...datos })
    assert.deepEqual(await enviar(ana, { contenido: '   ' }), { ok: false, error: 'mensaje-invalido' })
    assert.deepEqual(await enviar(ana, { contenido: 'x'.repeat(4001) }), { ok: false, error: 'mensaje-invalido' })
    assert.deepEqual(await enviar(intruso, { contenido: 'hola' }), { ok: false, error: 'sin-permiso' })
    assert.deepEqual(await enviar(ana, { canalId: 'voz-a', contenido: 'hola' }), { ok: false, error: 'sin-permiso' })
    assert.deepEqual(await pedir(intruso, 'canal:entrar', { servidorId: 's1', canalId: 'texto-d' }), { ok: false, error: 'sin-permiso' })
    assert.equal(guardados.length, 0)
  })

  test('frena a quien manda demasiados mensajes seguidos', async () => {
    const ana = cliente('ok-ana')
    await conectado(ana)
    const respuestas = []
    for (let i = 0; i < 12; i++) respuestas.push(await pedir(ana, 'mensaje:enviar', { servidorId: 's1', canalId: 'texto-e', contenido: `m${i}` }))
    assert.equal(respuestas.filter((r) => r.ok).length, 10)
    assert.deepEqual(respuestas.at(-1), { ok: false, error: 'muy-rapido' })
  })
})

describe('editar y borrar mensajes', () => {
  // ana escribe un mensaje en el canal y beto lo tiene abierto
  async function conMensaje(canalId) {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    await pedir(ana, 'canal:entrar', { servidorId: 's1', canalId })
    await pedir(beto, 'canal:entrar', { servidorId: 's1', canalId })
    const r = await pedir(ana, 'mensaje:enviar', { servidorId: 's1', canalId, contenido: 'hola' })
    return { ana, beto, mensajeId: r.mensaje.mensajeId }
  }

  test('la autora edita su mensaje y el cambio llega a todos', async () => {
    const { ana, beto, mensajeId } = await conMensaje('texto-f')
    const llega = siguiente(beto, 'mensaje:editado')
    const r = await pedir(ana, 'mensaje:editar', { servidorId: 's1', canalId: 'texto-f', mensajeId, contenido: '  hola a todos  ' })
    assert.equal(r.ok, true)
    const esperado = { mensajeId, servidorId: 's1', canalId: 'texto-f', contenido: 'hola a todos', editadoMs: r.mensaje.editadoMs }
    assert.deepEqual(r.mensaje, esperado)
    assert.deepEqual(await llega, esperado)
    assert.equal(guardados[0].contenido, 'hola a todos')
  })

  test('nadie edita un mensaje ajeno, ni vacío ni demasiado largo', async () => {
    const { ana, beto, mensajeId } = await conMensaje('texto-g')
    const editar = (s, datos) => pedir(s, 'mensaje:editar', { servidorId: 's1', canalId: 'texto-g', mensajeId, ...datos })
    assert.deepEqual(await editar(beto, { contenido: 'te cambio' }), { ok: false, error: 'sin-permiso' })
    assert.deepEqual(await editar(ana, { contenido: '  ' }), { ok: false, error: 'mensaje-invalido' })
    assert.deepEqual(await editar(ana, { contenido: 'x'.repeat(4001) }), { ok: false, error: 'mensaje-invalido' })
    assert.deepEqual(await editar(ana, { mensajeId: 'm99', contenido: 'otro' }), { ok: false, error: 'no-existe' })
    assert.deepEqual(await editar(ana, { mensajeId: '../x', contenido: 'otro' }), { ok: false, error: 'datos-invalidos' })
    assert.equal(guardados[0].contenido, 'hola')
  })

  test('la autora borra su mensaje y desaparece para todos', async () => {
    const { ana, beto, mensajeId } = await conMensaje('texto-h')
    const llega = siguiente(beto, 'mensaje:borrado')
    assert.deepEqual(await pedir(ana, 'mensaje:borrar', { servidorId: 's1', canalId: 'texto-h', mensajeId }), { ok: true })
    assert.deepEqual(await llega, { mensajeId, servidorId: 's1', canalId: 'texto-h' })
    assert.equal(guardados[0].borrado, true)
  })

  test('otro miembro no puede borrar, pero el propietario sí', async () => {
    const { beto, mensajeId } = await conMensaje('texto-i')
    const borrar = (s) => pedir(s, 'mensaje:borrar', { servidorId: 's1', canalId: 'texto-i', mensajeId })
    assert.deepEqual(await borrar(beto), { ok: false, error: 'sin-permiso' })
    const dueno = cliente('ok-dueno')
    await conectado(dueno)
    assert.deepEqual(await borrar(dueno), { ok: true })
    assert.deepEqual(await borrar(dueno), { ok: false, error: 'no-existe' })
  })

  test('alguien sin permiso en el canal no edita ni borra', async () => {
    const { mensajeId } = await conMensaje('texto-j')
    const intruso = cliente('ok-intruso')
    await conectado(intruso)
    const datos = { servidorId: 's1', canalId: 'texto-j', mensajeId }
    assert.deepEqual(await pedir(intruso, 'mensaje:editar', { ...datos, contenido: 'x' }), { ok: false, error: 'sin-permiso' })
    assert.deepEqual(await pedir(intruso, 'mensaje:borrar', datos), { ok: false, error: 'sin-permiso' })
  })
})

test('duracionTexto', () => {
  assert.equal(duracionTexto(0), '00:00:00')
  assert.equal(duracionTexto(1458000), '00:24:18')
  assert.equal(duracionTexto(3725000), '01:02:05')
})

describe('presencia (TW 10)', () => {
  test('ver un servidor trae quien de sus miembros esta en linea', async () => {
    const ana = cliente('ok-pres-ana')
    const beto = cliente('ok-pres-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    const r = await pedir(ana, 'servidor:ver', { servidorId: 's-pres' })
    assert.equal(r.ok, true)
    assert.equal(r.presencia['pres-ana'], true)
    assert.equal(r.presencia['pres-beto'], true)
    assert.equal(r.presencia['pres-caro'], false)
  })

  test('avisa cuando un miembro se conecta y, tras la espera, cuando se desconecta', async () => {
    const ana = cliente('ok-pres-ana')
    await conectado(ana)
    await pedir(ana, 'servidor:ver', { servidorId: 's-pres' })
    const entra = siguiente(ana, 'presencia:cambio', (d) => d.uid === 'pres-caro')
    const caro = cliente('ok-pres-caro')
    await conectado(caro)
    assert.deepEqual(await entra, { uid: 'pres-caro', enLinea: true })
    const sale = siguiente(ana, 'presencia:cambio', (d) => d.uid === 'pres-caro')
    caro.disconnect()
    assert.deepEqual(await sale, { uid: 'pres-caro', enLinea: false })
  })

  test('recargar la pagina no marca a nadie como desconectado', async () => {
    const ana = cliente('ok-pres-ana')
    const dani = cliente('ok-pres-dani')
    await Promise.all([conectado(ana), conectado(dani)])
    await pedir(ana, 'servidor:ver', { servidorId: 's-pres' })
    const avisos = []
    ana.on('presencia:cambio', (d) => d.uid === 'pres-dani' && avisos.push(d))
    dani.disconnect()
    await esperar(30)
    await conectado(cliente('ok-pres-dani'))
    await esperar(150)
    assert.deepEqual(avisos, [])
  })

  test('no avisa de personas que no son miembros del servidor', async () => {
    const ana = cliente('ok-pres-ana')
    await conectado(ana)
    const r = await pedir(ana, 'servidor:ver', { servidorId: 's-pres' })
    assert.equal('pres-otro' in r.presencia, false)
    let llego = false
    ana.on('presencia:cambio', (d) => d.uid === 'pres-otro' && (llego = true))
    await conectado(cliente('ok-pres-otro'))
    await esperar(50)
    assert.equal(llego, false)
  })
})

describe('indicador de escritura (TW 10)', () => {
  async function enCanal(canalId) {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    await pedir(ana, 'canal:entrar', { servidorId: 's1', canalId })
    await pedir(beto, 'canal:entrar', { servidorId: 's1', canalId })
    return { ana, beto }
  }

  test('llega a los demas del canal y no a quien escribe', async () => {
    const { ana, beto } = await enCanal('texto-esc1')
    let ecoAna = false
    ana.on('escritura:estado', () => (ecoAna = true))
    const llega = siguiente(beto, 'escritura:estado')
    ana.emit('escritura', { servidorId: 's1', canalId: 'texto-esc1', escribiendo: true })
    assert.deepEqual(await llega, { servidorId: 's1', canalId: 'texto-esc1', uid: 'ana', escribiendo: true })
    await esperar(30)
    assert.equal(ecoAna, false)
  })

  test('se apaga al enviar el mensaje', async () => {
    const { ana, beto } = await enCanal('texto-esc2')
    const empieza = siguiente(beto, 'escritura:estado', (d) => d.escribiendo)
    ana.emit('escritura', { servidorId: 's1', canalId: 'texto-esc2', escribiendo: true })
    await empieza
    const termina = siguiente(beto, 'escritura:estado', (d) => !d.escribiendo)
    await pedir(ana, 'mensaje:enviar', { servidorId: 's1', canalId: 'texto-esc2', contenido: 'listo' })
    assert.deepEqual(await termina, { servidorId: 's1', canalId: 'texto-esc2', uid: 'ana', escribiendo: false })
  })

  test('se apaga si quien escribia se desconecta', async () => {
    const { ana, beto } = await enCanal('texto-esc3')
    const empieza = siguiente(beto, 'escritura:estado', (d) => d.escribiendo)
    ana.emit('escritura', { servidorId: 's1', canalId: 'texto-esc3', escribiendo: true })
    await empieza
    const termina = siguiente(beto, 'escritura:estado', (d) => !d.escribiendo)
    ana.disconnect()
    assert.equal((await termina).uid, 'ana')
  })

  test('se ignora en un canal que no se abrio con permiso', async () => {
    const { beto } = await enCanal('texto-esc4')
    const intruso = cliente('ok-intruso')
    await conectado(intruso)
    let llego = false
    beto.on('escritura:estado', () => (llego = true))
    intruso.emit('escritura', { servidorId: 's1', canalId: 'texto-esc4', escribiendo: true })
    await esperar(50)
    assert.equal(llego, false)
  })
})

describe('archivo de la grabacion (TW 19)', () => {
  // ana pide grabar, beto acepta y beto la detiene; regresa el nombre del archivo
  async function grabada(canalId) {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    for (const s of [ana, beto]) await pedir(s, 'sala:unirse', { servidorId: 's1', canalId })
    const { grabacion } = await pedir(ana, 'grabacion:solicitar')
    const grabando = siguiente(ana, 'grabacion:estado', (d) => d.grabacion?.fase === 'grabando')
    await pedir(beto, 'grabacion:responder', { id: grabacion.id, acepta: true })
    const enCurso = (await grabando).grabacion
    assert.match(enCurso.archivo, /^[0-9a-f-]{36}$/)
    const fin = siguiente(ana, 'grabacion:estado', (d) => d.grabacion === null)
    await pedir(beto, 'grabacion:detener')
    const { archivo } = await fin
    assert.equal(archivo, enCurso.archivo)
    return { ana, beto, archivo }
  }

  test('quien la pidio recibe el enlace, sube y se guardan los metadatos', async () => {
    const { ana, archivo } = await grabada('voz-a1')
    const subida = await pedir(ana, 'grabacion:subida', { archivo })
    assert.equal(subida.ok, true)
    const ruta = subida.url.slice('https://supabase.test/subir/'.length).split('?')[0]
    assert.match(ruta, new RegExp(`^s1/sesion-\\d+/${archivo}\\.webm$`))
    subidos.set(ruta, 12345)

    const r = await pedir(ana, 'grabacion:guardada', { archivo })
    assert.equal(r.ok, true)
    assert.equal(metadatos.length, 1)
    const m = metadatos[0]
    assert.equal(m.grabacionId, archivo)
    assert.equal(m.creadorUid, 'ana')
    assert.equal(m.tamano, 12345)
    assert.equal(m.ruta, ruta)
    assert.equal(m.canalId, 'voz-a1')
    assert.deepEqual([m.aceptaron, m.participantes], [2, 2])
    assert.ok(m.fin >= m.inicio)

    // ya guardada no se puede volver a subir ni guardar
    assert.deepEqual(await pedir(ana, 'grabacion:subida', { archivo }), { ok: false, error: 'sin-grabacion' })
  })

  test('nadie mas puede subir la grabacion de otra persona', async () => {
    const { beto, archivo } = await grabada('voz-a2')
    assert.deepEqual(await pedir(beto, 'grabacion:subida', { archivo }), { ok: false, error: 'sin-permiso' })
    assert.deepEqual(await pedir(beto, 'grabacion:guardada', { archivo }), { ok: false, error: 'sin-permiso' })
    assert.deepEqual(await pedir(beto, 'grabacion:subida', { archivo: 'inventado' }), { ok: false, error: 'sin-grabacion' })
  })

  test('no guarda metadatos si el archivo no se subio', async () => {
    const { ana, archivo } = await grabada('voz-a3')
    assert.deepEqual(await pedir(ana, 'grabacion:guardada', { archivo }), { ok: false, error: 'sin-archivo' })
    assert.equal(metadatos.length, 0)
  })

  test('una solicitud que nunca empezo a grabarse no deja nada que subir', async () => {
    const ana = cliente('ok-ana')
    const beto = cliente('ok-beto')
    await Promise.all([conectado(ana), conectado(beto)])
    for (const s of [ana, beto]) await pedir(s, 'sala:unirse', { servidorId: 's1', canalId: 'voz-a4' })
    await pedir(ana, 'grabacion:solicitar')
    const fin = siguiente(ana, 'grabacion:estado', (d) => d.grabacion === null)
    await pedir(ana, 'grabacion:cancelar')
    assert.equal('archivo' in (await fin), false)
  })

  test('solo los miembros reciben el enlace para escuchar', async () => {
    const { ana, archivo } = await grabada('voz-a5')
    const { url } = await pedir(ana, 'grabacion:subida', { archivo })
    subidos.set(url.slice('https://supabase.test/subir/'.length).split('?')[0], 999)
    const { grabacion } = await pedir(ana, 'grabacion:guardada', { archivo })

    const r = await pedir(ana, 'grabacion:url', grabacion)
    assert.equal(r.ok, true)
    assert.match(r.url, /^https:\/\/supabase\.test\/bajar\/s1\/.+\.webm\?expira=3600$/)

    const intruso = cliente('ok-intruso')
    await conectado(intruso)
    assert.deepEqual(await pedir(intruso, 'grabacion:url', grabacion), { ok: false, error: 'sin-permiso' })
    assert.deepEqual(await pedir(ana, 'grabacion:url', { ...grabacion, grabacionId: 'no-hay' }), { ok: false, error: 'no-existe' })
    assert.deepEqual(await pedir(ana, 'grabacion:url', { servidorId: '../x' }), { ok: false, error: 'datos-invalidos' })
  })
})

test('la URL de Supabase se queda solo con el origen del proyecto', () => {
  assert.equal(urlDelProyecto('https://abc123.supabase.co/rest/v1/'), 'https://abc123.supabase.co')
  assert.equal(urlDelProyecto('  https://abc123.supabase.co  '), 'https://abc123.supabase.co')
  assert.equal(urlDelProyecto(''), null)
  assert.equal(urlDelProyecto('no es url'), null)
})
