import { readJson } from './blocks'

// Qué trajo la descarga del respaldo, antes de tratar nada como archivo:
// { tipo: 'archivo', bytes } | { tipo: 'bloqueado' } | { tipo: 'error', message }
export async function leerRespaldo(response) {
  if (!response.ok) {
    const data = await readJson(response)
    if (response.status === 403 && data?.code === 'montos_bloqueados') return { tipo: 'bloqueado' }
    return { tipo: 'error', message: `No se pudo descargar el respaldo (error ${response.status}).` }
  }
  const contentType = (response.headers.get('Content-Type') ?? '').toLowerCase()
  if (contentType.includes('json') || contentType.includes('text/html')) {
    return { tipo: 'error', message: 'El servidor no devolvió un archivo de Excel. Inténtalo de nuevo.' }
  }
  return { tipo: 'archivo', bytes: await response.arrayBuffer() }
}
