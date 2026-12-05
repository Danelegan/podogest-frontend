// Token de desbloqueo de montos ("clave de Ganancias"). Vive SOLO en esta
// variable de módulo: nunca en el almacenamiento del navegador, cookies, URL ni
// consola. Recargar la página lo borra. Sin dependencias, para que lo use
// authFetch sin ciclos de importación.

// Se descarta un poco antes de que venza en el servidor.
const MARGEN_MS = 10000

let token = null
let venceEn = 0
let temporizador = null
// Sube con cada bloqueo: un desbloqueo pedido antes (por ejemplo, justo antes
// de cerrar sesión) no puede volver a abrir los montos.
let bloqueos = 0
// `version` cambia al desbloquear y al bloquear: quien muestra montos la usa
// para descartar lo que tenía y volver a pedirlo.
let estado = { desbloqueado: false, venceEn: null, version: 0 }
const oyentes = new Set()

function publicar() {
  estado = { desbloqueado: token !== null, venceEn: token ? venceEn : null, version: estado.version + 1 }
  oyentes.forEach((oyente) => oyente())
}

export const estadoMontos = () => estado

export function suscribirMontos(oyente) {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

export function bloquear() {
  bloqueos += 1
  clearTimeout(temporizador)
  temporizador = null
  if (token === null) return
  token = null
  venceEn = 0
  publicar()
}

// Marca para pasar a guardarToken al volver la respuesta del desbloqueo.
export const marcaDeBloqueo = () => bloqueos

// `pedidoEn`: cuándo se envió la petición, para no alargar la vigencia.
export function guardarToken(nuevo, segundos, { pedidoEn = Date.now(), marca = bloqueos } = {}) {
  if (marca !== bloqueos) return false
  const duracion = pedidoEn + segundos * 1000 - MARGEN_MS - Date.now()
  if (!(duracion > 0)) return false
  clearTimeout(temporizador)
  token = nuevo
  venceEn = Date.now() + duracion
  temporizador = setTimeout(bloquear, duracion)
  publicar()
  return true
}

// El token vigente o null. Revisa la hora además del temporizador, que el
// navegador puede atrasar con la pestaña en segundo plano o el equipo dormido.
export function tokenMontos() {
  if (token !== null && Date.now() >= venceEn) bloquear()
  return token
}

// El servidor rechazó `enviado`: se bloquea, salvo que ya haya uno más nuevo.
export function bloquearSiEs(enviado) {
  if (enviado && enviado === token) bloquear()
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tokenMontos()
  })
}
