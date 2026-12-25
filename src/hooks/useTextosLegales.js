// Textos legales vigentes (términos, privacidad, datos de salud) desde el backend.
// Endpoint público con límite anónimo (100 por hora): se pide UNA sola vez por
// visita. La promesa se comparte entre todos los componentes y el resultado
// queda en memoria hasta recargar la página, también si falló.
import { useEffect, useState } from 'react'
import API_BASE_URL from '../config/api'

const TEXTOS_URL = `${API_BASE_URL}/api/consentimientos/textos/`

const SHA256_RE = /^[0-9a-f]{64}$/i

// Solo pasan los elementos con la forma esperada; el resto se ignora.
function esTextoValido(item) {
  return (
    typeof item?.tipo === 'string' &&
    typeof item.version === 'string' &&
    typeof item.sha256 === 'string' &&
    SHA256_RE.test(item.sha256) &&
    typeof item.texto === 'string' &&
    item.texto.trim() !== ''
  )
}

// { textos: [{ tipo, version, sha256, texto }], error: boolean }
let resultado = null
let promesa = null
// Componentes montados: se enteran cuando una recarga termina.
const oyentes = new Set()

function cargarTextos() {
  if (!promesa) {
    const actual = fetch(TEXTOS_URL)
      .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
      .then((data) => ({
        textos: (Array.isArray(data) ? data : [])
          .filter(esTextoValido)
          .map(({ tipo, version, sha256, texto }) => ({ tipo, version, sha256, texto })),
        error: false,
      }))
      .catch(() => ({ textos: [], error: true }))
      .then((final) => {
        // Una recarga posterior reemplaza a esta petición: su resultado ya no vale.
        if (promesa === actual) {
          resultado = final
          oyentes.forEach((oyente) => oyente(final))
        }
        return final
      })
    promesa = actual
  }
  return promesa
}

// Solo cuando el backend dice que los textos cambiaron (400 al reservar): borra
// la caché y los pide otra vez. Quien use el hook vuelve a "cargando".
export function recargarTextosLegales() {
  resultado = null
  promesa = null
  oyentes.forEach((oyente) => oyente(null))
  return cargarTextos()
}

// { textos, cargando, error, disponible }. Nunca lanza: si falla o la lista viene
// vacía, disponible es false y quien lo use muestra su mensaje de "no disponible".
// activo: false no pide nada (la reserva solo pide los textos con el modal abierto).
export function useTextosLegales({ activo = true } = {}) {
  const [estado, setEstado] = useState(resultado)

  useEffect(() => {
    oyentes.add(setEstado)
    return () => oyentes.delete(setEstado)
  }, [])

  useEffect(() => {
    if (!activo || estado) return undefined
    let vigente = true
    // Si una recarga reemplazó esta petición, resultado aún es null: el
    // resultado nuevo llega por los oyentes.
    cargarTextos().then(() => {
      if (vigente && resultado) setEstado(resultado)
    })
    return () => {
      vigente = false
    }
  }, [activo, estado])

  const textos = estado?.textos ?? []
  return {
    textos,
    cargando: estado === null,
    error: estado?.error ?? false,
    disponible: textos.length > 0,
  }
}

// El texto vigente de un tipo ('terminos', 'privacidad', 'datos_salud') o null.
export function useTextoLegal(tipo) {
  const { textos, cargando, error } = useTextosLegales()
  const texto = textos.find((item) => item.tipo === tipo) ?? null
  return { texto, cargando, error, disponible: texto !== null }
}
