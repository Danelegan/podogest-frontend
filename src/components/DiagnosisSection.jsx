import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Pause, Play } from 'lucide-react'
import { DIAGNOSIS_DURATION, DIAGNOSIS_DURATION_LONG, DIAGNOSIS_SERVICE, DIAGNOSIS_TERMS } from '../config/diagnosis'
import './DiagnosisSection.css'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribeToMotion(onChange) {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

// Con movimiento reducido o ahorro de datos queda solo la foto.
const canPlayClip = () =>
  !window.matchMedia(REDUCED_MOTION).matches && !navigator.connection?.saveData

// Foto de la revisión y, encima, el mismo momento en un clip corto sin sonido.
// El clip se descarga al acercarse a la sección y se detiene fuera de pantalla;
// si no carga o el navegador no lo deja partir, se sigue viendo la foto.
function DiagnosisMedia() {
  const frameRef = useRef(null)
  const videoRef = useRef(null)
  const clipAllowed = useSyncExternalStore(subscribeToMotion, canPlayClip)
  const [isNear, setIsNear] = useState(false)
  const [wasNear, setWasNear] = useState(false)
  const [pausedByUser, setPausedByUser] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [hasStarted, setHasStarted] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)

  const showClip = clipAllowed && wasNear && !hasFailed

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsNear(entry.isIntersecting)
        if (entry.isIntersecting) setWasNear(true)
      },
      { rootMargin: '200px 0px' },
    )
    observer.observe(frameRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!showClip || !video) return
    if (isNear && !pausedByUser) video.play().catch(() => {})
    else video.pause()
  }, [showClip, isNear, pausedByUser])

  const togglePlayback = () => {
    if (isPlaying) {
      setPausedByUser(true)
    } else {
      setPausedByUser(false)
      // También aquí: si el navegador bloqueó el inicio automático, solo
      // acepta reproducir dentro del clic.
      videoRef.current?.play().catch(() => {})
    }
  }

  return (
    <div className="diagnosis__visual" ref={frameRef}>
      <img
        className="diagnosis__media"
        src="/diagnostico.webp"
        alt="Podóloga con guantes, mascarilla y antiparras revisando el pie de un paciente en la clínica"
        width="960"
        height="1200"
        loading="lazy"
        decoding="async"
      />
      {showClip && (
        <video
          ref={videoRef}
          className={`diagnosis__media diagnosis__clip${hasStarted ? ' diagnosis__clip--on' : ''}`}
          src="/diagnostico.mp4"
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => {
            setIsPlaying(true)
            setHasStarted(true)
          }}
          onPause={() => setIsPlaying(false)}
          onError={() => setHasFailed(true)}
        />
      )}
      <p className="diagnosis__tag">Nuevo · {DIAGNOSIS_DURATION}</p>
      {showClip && (
        <button
          type="button"
          className="diagnosis__toggle"
          aria-label={isPlaying ? 'Pausar video' : 'Reproducir video'}
          onClick={togglePlayback}
        >
          {isPlaying ? (
            <Pause size={18} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          ) : (
            <Play size={18} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  )
}

function DiagnosisSection({ onRequestService }) {
  return (
    <section className="diagnosis" id="diagnostico" aria-labelledby="diagnosis-title">
      <div className="diagnosis__container">
        <DiagnosisMedia />

        <div className="diagnosis__content">
          <h2 id="diagnosis-title" className="diagnosis__title">
            ¿Dolor o molestias? Revisa tus pies por <span className="diagnosis__price">$5.000</span>
          </h2>
          <p className="diagnosis__text">
            Un diagnóstico podológico de {DIAGNOSIS_DURATION_LONG} para saber qué tienen tus pies.
          </p>
          <p className="diagnosis__terms">{DIAGNOSIS_TERMS}</p>
          <button
            type="button"
            className="diagnosis__book"
            onClick={() => onRequestService(DIAGNOSIS_SERVICE)}
          >
            Reservar diagnóstico
          </button>
        </div>
      </div>
    </section>
  )
}

export default DiagnosisSection
