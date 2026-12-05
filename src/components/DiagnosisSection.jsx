import { DIAGNOSIS_DURATION, DIAGNOSIS_SERVICE, DIAGNOSIS_TERMS } from '../config/diagnosis'
import './DiagnosisSection.css'

function DiagnosisSection({ onRequestService }) {
  return (
    <section className="diagnosis" id="diagnostico" aria-labelledby="diagnosis-title">
      <div className="diagnosis__container">
        {/* Decorativa: "nuevo" y el precio se leen en el texto de al lado. */}
        <div className="diagnosis__cloud" aria-hidden="true">
          <svg viewBox="0 0 300 215">
            <path d="M70 195C32 195 8 172 8 142c0-26 18-45 43-49C50 58 76 35 108 38c14-22 38-33 64-30 34 4 58 28 62 58 34 2 58 28 58 62 0 38-28 67-68 67Z" />
          </svg>
          <p>
            <span className="diagnosis__tag">Nuevo</span>
            <span className="diagnosis__name">Diagnóstico podológico</span>
            <span className="diagnosis__price">$5.000</span>
          </p>
        </div>

        <div className="diagnosis__content">
          <h2 id="diagnosis-title" className="diagnosis__title">
            ¿Dolor o molestias? Revisa tus pies por $5.000
          </h2>
          <p className="diagnosis__text">
            Un diagnóstico podológico de {DIAGNOSIS_DURATION} para saber qué tienen tus pies.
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
