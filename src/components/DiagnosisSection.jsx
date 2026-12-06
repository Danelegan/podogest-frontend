import { DIAGNOSIS_DURATION, DIAGNOSIS_DURATION_LONG, DIAGNOSIS_SERVICE, DIAGNOSIS_TERMS } from '../config/diagnosis'
import './DiagnosisSection.css'

// Pie izquierdo visto desde la planta (viewBox propio de 100 × 220).
const SOLE =
  'M50 60C76 58 90 80 87 106C84 128 72 140 74 161C77 188 66 208 47 208C28 208 20 190 24 169C28 148 22 131 15 113C6 86 23 62 50 60Z'

// Dedos: [cx, cy, rx, ry, giro], del mayor al menor.
const TOES = [
  [72, 35, 13, 17, 8],
  [49, 29, 8, 11, 0],
  [33, 35, 7, 9.5, -10],
  [20, 46, 6, 8, -18],
  [11, 61, 5, 7, -24],
]

// Curvas de nivel: la misma planta, reducida hacia el metatarso.
const LEVELS = [
  [52, 108, 0.74],
  [52, 104, 0.5],
  [52, 100, 0.27],
]

function Foot({ transform }) {
  return (
    <g transform={transform}>
      <path d={SOLE} />
      {TOES.map(([cx, cy, rx, ry, turn]) => (
        <ellipse key={cx} cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${turn} ${cx} ${cy})`} />
      ))}
      <g className="diagnosis__levels">
        {LEVELS.map(([x, y, scale]) => (
          <path
            key={`${y}-${scale}`}
            d={SOLE}
            transform={`translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`}
          />
        ))}
      </g>
    </g>
  )
}

function Illustration() {
  return (
    <svg className="diagnosis__art" viewBox="0 0 440 440" aria-hidden="true" focusable="false">
      <circle className="diagnosis__disc" cx="220" cy="215" r="190" />
      <circle className="diagnosis__ring" cx="220" cy="215" r="212" />

      <g className="diagnosis__lines">
        <Foot transform="translate(88 48) rotate(-9 50 130) scale(1.12)" />
        <Foot transform="translate(332 62) scale(-1.12 1.12) rotate(-9 50 130)" />
        {/* Ramita */}
        <path d="M376 322C398 282 404 232 394 168" />
        <path d="M399 270C418 266 429 252 430 236C413 238 401 251 399 270Z" />
        <path d="M400 232C385 224 377 211 378 196C392 201 401 214 400 232Z" />
        <path d="M394 168C383 156 382 141 390 128C400 139 402 154 394 168Z" />
      </g>

      <g className="diagnosis__accent">
        <path d="M398 204C415 200 425 187 426 171C409 173 398 186 398 204Z" />
        <path d="M399 204L417 182" />
        <path d="M52 108h20M62 98v20" />
        <path d="M350 56h14M357 49v14" />
      </g>
    </svg>
  )
}

// Línea de signos vitales. Con movimiento, un latido con estela la recorre; con
// movimiento reducido queda el trazo estático. Solo CSS (DiagnosisSection.css).
function Heartbeat() {
  return (
    <div className="diagnosis__rule" aria-hidden="true">
      <svg className="diagnosis__beat-still" viewBox="0 0 56 24" width="56" height="24" focusable="false">
        <path d="M0 12h12l5-9 8 18 6-13 4 4h21" />
      </svg>
      <div className="diagnosis__sweep">
        <svg viewBox="0 0 140 24" width="140" height="24" focusable="false">
          <defs>
            <linearGradient id="diagnosis-trail" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="140" y2="0">
              <stop offset="0" stopColor="currentColor" stopOpacity="0" />
              <stop offset="0.65" stopColor="currentColor" stopOpacity="1" />
            </linearGradient>
          </defs>
          {/* Pico, caída y pico pequeño. */}
          <path d="M0 12H92l5-9 8 18 6-13 4 4H140" stroke="url(#diagnosis-trail)" />
        </svg>
      </div>
    </div>
  )
}

function DiagnosisSection({ onRequestService }) {
  return (
    <section className="diagnosis" id="diagnostico" aria-labelledby="diagnosis-title">
      <div className="diagnosis__container">
        <div className="diagnosis__visual">
          <Illustration />
          <div className="diagnosis__ticket">
            <p className="diagnosis__ticket-top">
              <span>Nuevo</span>
              <span>{DIAGNOSIS_DURATION}</span>
            </p>
            <p className="diagnosis__ticket-name">Diagnóstico podológico</p>
            <p className="diagnosis__ticket-price">$5.000</p>
          </div>
        </div>

        <div className="diagnosis__content">
          <h2 id="diagnosis-title" className="diagnosis__title">
            ¿Dolor o molestias? Revisa tus pies por <em>$5.000</em>
          </h2>
          <p className="diagnosis__text">
            Un diagnóstico podológico de {DIAGNOSIS_DURATION_LONG} para saber qué tienen tus pies.
          </p>
          <Heartbeat />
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
