// Convierte un texto legal en formato plano en bloques que se dibujan con
// elementos de React (sin HTML inyectado):
// - "## Título" → encabezado de sección
// - "- elemento" → lista (líneas seguidas)
// - el resto → párrafos, separados por una línea en blanco

// "1. Cómo reservar" → "seccion-1-como-reservar"; únicos dentro del documento.
function crearSlug(texto, usados) {
  const base =
    'seccion-' +
    (texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'sin-titulo')
  let slug = base
  let n = 2
  while (usados.has(slug)) {
    slug = `${base}-${n}`
    n += 1
  }
  usados.add(slug)
  return slug
}

// [{ tipo: 'titulo', texto, id } | { tipo: 'parrafo', texto } | { tipo: 'lista', items }]
export function parseLegalText(texto) {
  const bloques = []
  const usados = new Set()
  let parrafo = []
  let lista = []

  const cerrarParrafo = () => {
    if (parrafo.length) bloques.push({ tipo: 'parrafo', texto: parrafo.join(' ') })
    parrafo = []
  }
  const cerrarLista = () => {
    if (lista.length) bloques.push({ tipo: 'lista', items: lista })
    lista = []
  }

  for (const linea of String(texto ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const limpia = linea.trim()
    if (limpia === '') {
      cerrarParrafo()
      cerrarLista()
    } else if (limpia.startsWith('## ')) {
      cerrarParrafo()
      cerrarLista()
      const titulo = limpia.slice(3).trim()
      bloques.push({ tipo: 'titulo', texto: titulo, id: crearSlug(titulo, usados) })
    } else if (limpia.startsWith('- ')) {
      cerrarParrafo()
      lista.push(limpia.slice(2).trim())
    } else {
      cerrarLista()
      parrafo.push(limpia)
    }
  }
  cerrarParrafo()
  cerrarLista()
  return bloques
}

// Secciones para el índice. Si el texto empieza con un título, es el nombre del
// documento (ya está en el <h1>): se muestra, pero no entra en el índice.
export function legalIndex(bloques) {
  const titulos = bloques.filter((bloque) => bloque.tipo === 'titulo')
  return bloques[0]?.tipo === 'titulo' ? titulos.slice(1) : titulos
}
