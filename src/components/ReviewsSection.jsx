import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Star } from 'lucide-react'
import { CLINIC_MAPS_URL } from '../config/clinic'
import { GOOGLE_RATING, GOOGLE_REVIEW_COUNT, reviewsData } from '../data/reviews'
import './ReviewsSection.css'

const formatRating = (value) => value.toLocaleString('es-CL', { maximumFractionDigits: 1 })

// Cinco estrellas rellenas hasta `value` (admite decimales: 4,9).
function Stars({ value }) {
  return (
    <span className="reviews__stars" role="img" aria-label={`${formatRating(value)} de 5 estrellas`}>
      {[0, 1, 2, 3, 4].map((index) => {
        const fill = Math.min(1, Math.max(0, value - index))
        return (
          <span key={index} className="reviews__star" aria-hidden="true">
            <Star className="reviews__star-outline" strokeWidth={1.5} />
            <span className="reviews__star-fill" style={{ width: `${fill * 100}%` }}>
              <Star strokeWidth={1.5} fill="currentColor" />
            </span>
          </span>
        )
      })}
    </span>
  )
}

// Colores de los círculos, como los perfiles sin foto de Google (ver el CSS).
const AVATAR_COLORS = 6

function ReviewCard({ review, index, trackRef }) {
  const { name, stars, date, text } = review
  const cardRef = useRef(null)
  const textRef = useRef(null)
  const [isAway, setIsAway] = useState(false)
  const [isLong, setIsLong] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  // La tarjeta que asoma se ve más tenue y crece al entrar en la fila, sea con
  // los botones, el dedo o el teclado.
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return undefined
    const observer = new IntersectionObserver(
      ([entry]) => setIsAway(entry.intersectionRatio < 0.6),
      { root: trackRef.current, threshold: 0.6 },
    )
    observer.observe(cardRef.current)
    return () => observer.disconnect()
  }, [trackRef])

  // "Leer más" solo si el texto no cabe en cuatro líneas.
  useEffect(() => {
    if (isOpen || !('ResizeObserver' in window)) return undefined
    const element = textRef.current
    const observer = new ResizeObserver(() => {
      setIsLong(element.scrollHeight > element.clientHeight + 2)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [isOpen])

  return (
    <li ref={cardRef} className={`reviews__item${isAway ? ' reviews__item--away' : ''}`}>
      <div className="reviews__card">
        <div className="reviews__author">
          <span
            className={`reviews__initial reviews__initial--${(index % AVATAR_COLORS) + 1}`}
            aria-hidden="true"
          >
            {name.charAt(0)}
          </span>
          <div>
            <p className="reviews__name">{name}</p>
            <div className="reviews__meta">
              <Stars value={stars} />
              <span className="reviews__date">{date}</span>
            </div>
          </div>
        </div>
        <p ref={textRef} className={`reviews__text${isOpen ? ' reviews__text--open' : ''}`}>
          {text}
        </p>
        {isLong && (
          <button
            type="button"
            className="reviews__more"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((open) => !open)}
          >
            {isOpen ? 'Leer menos' : 'Leer más'}
            <span className="reviews__sr-only"> de la reseña de {name}</span>
          </button>
        )}
      </div>
    </li>
  )
}

function ReviewsSection() {
  const trackRef = useRef(null)
  const [edges, setEdges] = useState({ atStart: true, atEnd: false })

  const updateEdges = useCallback(() => {
    const track = trackRef.current
    if (!track) return
    const atStart = track.scrollLeft <= 1
    const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1
    setEdges((prev) => (prev.atStart === atStart && prev.atEnd === atEnd ? prev : { atStart, atEnd }))
  }, [])

  useEffect(() => {
    updateEdges()
    window.addEventListener('resize', updateEdges)
    return () => window.removeEventListener('resize', updateEdges)
  }, [updateEdges])

  // Avanza o retrocede una tarjeta.
  const move = (direction) => {
    const track = trackRef.current
    const [first, second] = track.children
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    track.scrollBy({
      left: direction * (second.offsetLeft - first.offsetLeft),
      behavior: reduceMotion ? 'auto' : 'smooth',
    })
  }

  return (
    <section className="reviews" aria-labelledby="reviews-title">
      <div className="reviews__container">
        <div className="reviews__header">
          <div>
            <h2 className="reviews__title" id="reviews-title">
              Lo que dicen en Google
            </h2>
            <div className="reviews__summary">
              <span className="reviews__rating" aria-hidden="true">
                {formatRating(GOOGLE_RATING)}
              </span>
              <Stars value={GOOGLE_RATING} />
              <span className="reviews__count">{GOOGLE_REVIEW_COUNT} reseñas</span>
            </div>
          </div>

          <div className="reviews__controls">
            {/* aria-disabled, no disabled: el botón conserva el foco al llegar al borde. */}
            <button
              type="button"
              className="reviews__arrow"
              aria-label="Reseña anterior"
              aria-controls="reviews-track"
              aria-disabled={edges.atStart || undefined}
              onClick={() => !edges.atStart && move(-1)}
            >
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="reviews__arrow"
              aria-label="Reseña siguiente"
              aria-controls="reviews-track"
              aria-disabled={edges.atEnd || undefined}
              onClick={() => !edges.atEnd && move(1)}
            >
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Enfocable: con el teclado se desliza con las flechas. */}
        <ul
          ref={trackRef}
          id="reviews-track"
          className="reviews__track"
          tabIndex={0}
          aria-label="Reseñas de pacientes"
          onScroll={updateEdges}
        >
          {reviewsData.map((review, index) => (
            <ReviewCard key={review.name} review={review} index={index} trackRef={trackRef} />
          ))}
        </ul>

        <a className="reviews__maps" href={CLINIC_MAPS_URL} target="_blank" rel="noopener noreferrer">
          Ver reseñas en Google Maps
          <span className="reviews__sr-only"> (se abre en una pestaña nueva)</span>
        </a>
      </div>
    </section>
  )
}

export default ReviewsSection
