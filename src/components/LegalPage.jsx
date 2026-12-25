import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import Navbar from './Navbar'
import Footer from './Footer'
import { useTextoLegal } from '../hooks/useTextosLegales'
import { legalIndex, parseLegalText } from '../utils/legalText'
import { COOKIES_BLOCKS, COOKIES_UPDATED, LEGAL_CONTACT_EMAIL, LEGAL_PAGES } from '../data/legal'
import './LegalPage.css'

// Una parte de párrafo: texto, enlace externo ({ texto, href }) o interno ({ texto, to }).
function Segment({ part }) {
  if (typeof part === 'string') return part
  if (part.to) {
    return (
      <Link to={part.to} className="legal__link">
        {part.texto}
      </Link>
    )
  }
  const isExternal = /^https?:/.test(part.href)
  return (
    <a
      href={part.href}
      className="legal__link"
      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {part.texto}
      {isExternal && <span className="legal__sr-only"> (se abre en una pestaña nueva)</span>}
    </a>
  )
}

function Paragraph({ texto }) {
  const parts = Array.isArray(texto) ? texto : [texto]
  return (
    <p className="legal__paragraph">
      {parts.map((part, index) => (
        <Segment key={index} part={part} />
      ))}
    </p>
  )
}

// Índice con anclas y cuerpo del documento, desde los bloques de parseLegalText.
function LegalDocument({ blocks }) {
  const { hash } = useLocation()
  const index = legalIndex(blocks)

  // El texto llega después de cargar la página: si la URL trae una sección
  // (#seccion-…), se baja hasta ella cuando ya existe.
  useEffect(() => {
    if (!hash) return
    // Los ids son ASCII: no hace falta decodificar (y un hash como #% no rompe nada).
    document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])

  return (
    <div className="legal__layout">
      {index.length > 0 && (
        <nav className="legal__toc" aria-labelledby="legal-toc-title">
          <h2 id="legal-toc-title" className="legal__toc-title">
            En esta página
          </h2>
          <ol className="legal__toc-list">
            {index.map(({ id, texto }) => (
              <li key={id}>
                <a href={`#${id}`} className="legal__toc-link">
                  {texto}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}

      <article className="legal__body">
        {blocks.map((block, position) => {
          if (block.tipo === 'titulo') {
            return (
              <h2 key={block.id} id={block.id} className="legal__heading">
                {block.texto}
              </h2>
            )
          }
          if (block.tipo === 'lista') {
            return (
              <ul key={position} className="legal__list">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{item}</li>
                ))}
              </ul>
            )
          }
          return <Paragraph key={position} texto={block.texto} />
        })}
      </article>
    </div>
  )
}

const SITE_URL = 'https://www.pasossaludables.cl'

// index.html ya trae una descripción y un canonical (los de la landing). Una
// segunda etiqueta los duplicaría, así que se cambian los existentes mientras
// se ve la página y se devuelven al salir.
function useHeadTag(selector, attribute, value) {
  useEffect(() => {
    const element = document.head.querySelector(selector)
    if (!element) return undefined
    const previous = element.getAttribute(attribute)
    element.setAttribute(attribute, value)
    return () => {
      if (previous === null) element.removeAttribute(attribute)
      else element.setAttribute(attribute, previous)
    }
  }, [selector, attribute, value])
}

// "Volver al inicio": enlace de React Router (sin recargar). La landing no
// reinicia el scroll, así que se sube antes de navegar; con Ctrl/Cmd/Mayús
// (pestaña o ventana nueva) no se toca.
function BackHomeLink() {
  const handleClick = (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    // 'instant': index.css usa scroll-behavior: smooth y la navegación cortaría la animación.
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  return (
    <Link to="/" className="legal__back" onClick={handleClick}>
      <ArrowLeft className="legal__back-icon" size={18} strokeWidth={2} aria-hidden="true" />
      Volver al inicio
    </Link>
  )
}

// Estructura común: Navbar, <h1>, contenido y Footer. El <title> lo sube React 19
// al <head>, como en NotFoundPage.
function LegalShell({ page, meta, children }) {
  const { hash } = useLocation()
  useHeadTag('meta[name="description"]', 'content', page.description)
  useHeadTag('link[rel="canonical"]', 'href', `${SITE_URL}${page.path}`)

  // Al llegar desde un enlace del footer, la página empieza arriba.
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
    // Solo al entrar a la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <title>{page.metaTitle}</title>
      <Navbar />
      <main className="legal">
        <div className="legal__container">
          <BackHomeLink />
          <header className="legal__header">
            <p className="legal__eyebrow">Información legal</p>
            <h1 className="legal__title">{page.title}</h1>
            {meta && <p className="legal__meta">{meta}</p>}
          </header>
          {children}
          <div className="legal__back-bottom">
            <BackHomeLink />
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}

// /terminos y /privacidad: el texto vigente de ese tipo, desde el backend.
export function LegalTextPage({ tipo }) {
  const page = LEGAL_PAGES[tipo]
  const { texto, cargando } = useTextoLegal(tipo)

  let content
  if (cargando) {
    content = (
      <p className="legal__status" role="status">
        Cargando el documento…
      </p>
    )
  } else if (!texto) {
    content = (
      <div className="legal__notice" role="status">
        <p>
          Estamos actualizando este documento. Escríbanos a{' '}
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="legal__link">
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </div>
    )
  } else {
    content = <LegalDocument blocks={parseLegalText(texto.texto)} />
  }

  return (
    <LegalShell page={page} meta={texto ? `Versión ${texto.version}` : null}>
      {content}
    </LegalShell>
  )
}

// "2026-11-01" → "1 de noviembre de 2026" (sin depender de la zona horaria).
function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('es-CL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

// /cookies: contenido propio (src/data/legal.js).
export function CookiesPage() {
  return (
    <LegalShell page={LEGAL_PAGES.cookies} meta={`Actualizada el ${formatDate(COOKIES_UPDATED)}`}>
      <LegalDocument blocks={COOKIES_BLOCKS} />
    </LegalShell>
  )
}

export function TerminosPage() {
  return <LegalTextPage tipo="terminos" />
}

export function PrivacidadPage() {
  return <LegalTextPage tipo="privacidad" />
}
