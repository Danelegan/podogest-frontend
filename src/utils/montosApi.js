import API_BASE_URL from '../config/api'
import { authFetch, SESSION_EXPIRED_MESSAGE } from './auth'
import { readJson } from './blocks'
import { guardarToken, marcaDeBloqueo } from './montosStore'

const DESBLOQUEAR_URL = `${API_BASE_URL}/api/ganancias/desbloquear/`
const TIMEOUT_MS = 20000
const SIN_CONEXION = 'No se pudo conectar con el servidor. Inténtalo de nuevo.'

// Retry-After en segundos -> el aviso de demasiados intentos. Sin la cabecera
// (o si CORS no la expone) no se inventa un plazo.
function mensajeDemasiados(retryAfter) {
  const segundos = Number(retryAfter)
  if (!Number.isFinite(segundos) || segundos <= 0) {
    return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
  }
  const minutos = Math.ceil(segundos / 60)
  return `Demasiados intentos. Espera ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e inténtalo de nuevo.`
}

function mensajeDeFallo(status, data, retryAfter) {
  if (data?.code === 'clave_incorrecta') return 'La clave no es correcta.'
  if (data?.code === 'clave_no_configurada') {
    return 'La clave no está configurada. Avisa a quien administra el sistema.'
  }
  if (status === 429) return mensajeDemasiados(retryAfter)
  if (status === 400) return 'La clave no tiene un formato válido. Revísala e inténtalo de nuevo.'
  if (status === 401) return SESSION_EXPIRED_MESSAGE
  return `No pudimos desbloquear (error ${status}). Inténtalo de nuevo.`
}

// { ok: true } o { ok: false, message }. La clave solo viaja en el cuerpo y no
// se guarda ni se registra en ninguna parte.
export async function desbloquear(clave) {
  const marca = marcaDeBloqueo()
  const pedidoEn = Date.now()
  const timeout = new AbortController()
  const timeoutId = setTimeout(() => timeout.abort(), TIMEOUT_MS)
  try {
    const response = await authFetch(DESBLOQUEAR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clave }),
      signal: timeout.signal,
    })
    const data = await readJson(response)
    if (!response.ok) {
      return { ok: false, message: mensajeDeFallo(response.status, data, response.headers.get('Retry-After')) }
    }
    const segundos = Number(data?.expira_en)
    if (typeof data?.token !== 'string' || !data.token || !guardarToken(data.token, segundos, { pedidoEn, marca })) {
      return { ok: false, message: 'No pudimos desbloquear. Inténtalo de nuevo.' }
    }
    return { ok: true }
  } catch {
    return { ok: false, message: SIN_CONEXION }
  } finally {
    clearTimeout(timeoutId)
  }
}
