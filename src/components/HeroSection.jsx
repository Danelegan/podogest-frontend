import { Award, ChevronRight, Star } from 'lucide-react'
import { CLINIC_ADDRESS } from '../config/clinic'
import { GOOGLE_RATING, GOOGLE_REVIEW_COUNT } from '../data/reviews'
import { specialtiesData } from '../data/services'
import { useNextSlots } from '../hooks/useNextSlots'
import { clinicNow } from '../utils/clinicDate'
import { addDays, formatWeekdayDate } from '../utils/schedule'
import './HeroSection.css'

// Mismo título que la tarjeta de servicios, para que el modal lo preseleccione.
const HOME_SERVICE = specialtiesData.find((service) => service.id === 'atencion-domicilio')?.title ?? ''

const WHATSAPP_URL = 'https://wa.me/56972836396'

// Sin la comuna: ya está en el título.
const STREET_ADDRESS = CLINIC_ADDRESS.split(',').slice(0, 2).join(',')

// "2026-12-28" -> { name: "Lunes", detail: "28 de diciembre" }; hoy y mañana por su nombre.
function dayLabel(date) {
  const [weekday, ...rest] = formatWeekdayDate(date).split(' ')
  const today = clinicNow().date
  let name = weekday.charAt(0).toUpperCase() + weekday.slice(1)
  if (date === today) name = 'Hoy'
  else if (date === addDays(today, 1)) name = 'Mañana'
  return { name, detail: rest.join(' ') }
}

function WhatsAppIcon() {
  return (
    <svg className="hero__whatsapp" viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#fff" />
      <path
        fill="#25d366"
        d="M12 .9A11.1 11.1 0 0 0 2.5 17.700L.9 23.100l5.600-1.500A11.100 11.100 0 1 0 12 .9Z"
      />
      <path
        fill="#fff"
        d="M17.500 14.400c-.3-.15-1.770-.870-2.040-.970-.280-.1-.480-.150-.680.150-.2.300-.770.970-.940 1.170-.180.200-.350.220-.650.070-.3-.150-1.260-.460-2.400-1.480a9 9 0 0 1-1.660-2.060c-.170-.300-.020-.460.130-.610.140-.130.300-.350.450-.520.150-.180.200-.300.300-.500.100-.200.050-.380-.030-.530-.070-.150-.670-1.610-.920-2.210-.240-.580-.490-.500-.670-.510h-.570c-.200 0-.520.070-.800.370-.270.300-1.040 1.020-1.040 2.480s1.070 2.880 1.220 3.080c.150.200 2.100 3.200 5.080 4.490.710.300 1.260.490 1.690.620.710.230 1.360.200 1.870.120.570-.090 1.770-.720 2.020-1.420.250-.700.250-1.300.170-1.420-.070-.130-.270-.200-.570-.350Z"
      />
    </svg>
  )
}

function NextSlots({ status, days, onRequestSlot, onOpenBooking }) {
  if (status === 'unavailable') {
    return (
      <button type="button" className="hero__book" onClick={onOpenBooking}>
        Reservar hora
      </button>
    )
  }

  return (
    <div className="hero__slots">
      <h2 className="hero__slots-title">Próximas horas disponibles</h2>
      {status === 'loading' ? (
        <div className="hero__days">
          <p className="hero__sr-only" role="status">Buscando horas disponibles</p>
          {[0, 1].map((row) => (
            <div key={row} className="hero__day hero__day--loading" aria-hidden="true">
              <p className="hero__day-name">
                <span>&nbsp;</span>
                <span className="hero__day-date">&nbsp;</span>
              </p>
              <div className="hero__times">
                {[0, 1, 2].map((slot) => (
                  <span key={slot} className="hero__time hero__time--empty" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ul className="hero__days">
          {days.map(({ date, times }) => {
            const { name, detail } = dayLabel(date)
            return (
              <li key={date} className="hero__day">
                <p className="hero__day-name">
                  <span>{name}</span> <span className="hero__day-date">{detail}</span>
                </p>
                <div className="hero__times">
                  {times.map((time) => (
                    <button
                      key={time}
                      type="button"
                      className="hero__time"
                      aria-label={`${time}, reservar ${name.toLowerCase()} ${detail}`}
                      onClick={() => onRequestSlot({ date, time })}
                    >
                      {time}
                    </button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <button type="button" className="hero__more" onClick={onOpenBooking}>
        <span className="hero__more-text">Ver más días y horas</span>
        <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  )
}

function HeroSection({ onOpenBooking, onRequestService, onRequestSlot, isBookingOpen, titleRef }) {
  const { status, days } = useNextSlots(isBookingOpen)

  return (
    <section className="hero" id="top">
      <div className="hero__container">
        <div className="hero__content">
          {/* tabIndex -1: recibe el foco al cerrar la reserva abierta desde /reservar. */}
          <h1 className="hero__title" ref={titleRef} tabIndex={-1}>
            Podología clínica <span className="hero__title-place">en Quinta Normal</span>
          </h1>

          <ul className="hero__badges">
            <li className="hero__badge">
              <strong>
                {GOOGLE_RATING.toLocaleString('es-CL')}
                <Star className="hero__star" size={15} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                en Google,
              </strong>{' '}
              {GOOGLE_REVIEW_COUNT} reseñas
            </li>
            <li className="hero__badge">
              <Award className="hero__badge-icon" size={17} strokeWidth={1.75} aria-hidden="true" />
              <strong>Más de 2 años</strong> de experiencia
            </li>
          </ul>
          <p className="hero__address">{STREET_ADDRESS}</p>

          <NextSlots
            status={status}
            days={days}
            onRequestSlot={onRequestSlot}
            onOpenBooking={onOpenBooking}
          />

          <div className="hero__links">
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="hero__link">
              <WhatsAppIcon />
              Consultar por WhatsApp
            </a>
            <button type="button" className="hero__link" onClick={() => onRequestService(HOME_SERVICE)}>
              <span className="hero__link-line">Pedir atención a domicilio</span>
            </button>
          </div>
        </div>
      </div>

      <figure className="hero__visual">
        {/* Imagen LCP: WebP liviano con el JPEG original como respaldo. */}
        <picture>
          <source srcSet="/Traje.webp" type="image/webp" />
          <img
            src="/Traje.jpeg"
            alt="Alejandra Villanueva, podóloga, sonriendo con su uniforme azul y gorro de flores"
            className="hero__image"
            width="1600"
            height="1600"
            fetchPriority="high"
          />
        </picture>
        <figcaption className="hero__caption">
          <span className="hero__caption-name">Alejandra Villanueva</span>
          <span className="hero__caption-role">Podóloga</span>
        </figcaption>
      </figure>
    </section>
  )
}

export default HeroSection
