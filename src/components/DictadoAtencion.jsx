import { useEffect, useRef, useState } from 'react'
import { Mic, Sparkles } from 'lucide-react'
import API_BASE_URL from '../config/api'
import { authFetch } from '../utils/auth'
import { DICTADO_MAXIMO, repartirDictado } from '../utils/dictado'

const URL = `${API_BASE_URL}/api/clinical-records/interpretar/`
const TIMEOUT_MS = 60000

const RETRY_HINT = 'Tu texto sigue aquí: puedes reintentar o llenar la ficha a mano.'

const messagesOf = (value) => {
  if (value == null) return []
  if (typeof value === 'string') return [value]
  return Object.values(value).flatMap(messagesOf)
}

function errorText(status, body) {
  if (status === 400) {
    const messages = messagesOf(body).join(' ')
    return messages || `No pudimos interpretar el texto. ${RETRY_HINT}`
  }
  if (status === 401) return `Tu sesión expiró. Copia tu texto y vuelve a iniciar sesión.`
  if (status === 403) return body?.detail ?? 'No tienes permiso para usar el dictado.'
  if (status === 404) return 'El dictado no está disponible ahora. Llena la ficha a mano.'
  if (status === 429) return body?.detail ?? `Demasiados intentos. ${RETRY_HINT}`
  if (status === 502) return `El servicio de dictado falló. ${RETRY_HINT}`
  return `No pudimos interpretar el texto (error ${status}). ${RETRY_HINT}`
}

const valuesText = (values) =>
  values.presionSistolica != null
    ? `${values.presionSistolica}/${values.presionDiastolica}`
    : Object.values(values).join(' ')

// "Dictar o escribir la atención": sends the text to be interpreted and puts
// the answer in the form. It never saves. The text lives in the modal
// (`text`), which counts it as unsaved until it has been interpreted.
// `read(campos, modo)` maps the answer and `onApply(changes, modo)` writes it.
function DictadoAtencion({ modo, text, onTextChange, onInterpreted, form, read, onApply, disabled, onSessionExpired }) {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')
  // Last answer: { modo, puestos, conflictos, sinUbicar }.
  const [result, setResult] = useState(null)
  const requestRef = useRef(null)
  // The answer arrives renders later: it must see the form as it is then.
  const latestRef = useRef({ form, read, onApply })
  useEffect(() => {
    latestRef.current = { form, read, onApply }
  })
  useEffect(() => () => requestRef.current?.abort(), [])

  const length = text.trim().length
  const isTooLong = length > DICTADO_MAXIMO
  const isBlocked = disabled || isBusy || length === 0 || isTooLong

  const interpret = async () => {
    if (isBlocked) return
    const controller = new AbortController()
    requestRef.current = controller
    setIsBusy(true)
    setError('')
    setResult(null)
    try {
      const response = await authFetch(URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Ficha-Version': '2' },
        body: JSON.stringify({ texto: text.trim(), modo }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(TIMEOUT_MS)]),
      })
      const body = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (!response.ok || !body?.campos) {
        setError(response.ok ? `La respuesta llegó incompleta. ${RETRY_HINT}` : errorText(response.status, body))
        if (response.status === 401) onSessionExpired()
        return
      }
      const latest = latestRef.current
      const found = latest.read(body.campos, modo)
      const { cambios, puestos, conflictos } = repartirDictado(found, latest.form)
      latest.onApply(cambios, modo)
      onInterpreted()
      const unplaced = [...messagesOf(body.sin_ubicar), ...found.sinUbicar]
      setResult({ modo, puestos, conflictos, sinUbicar: unplaced.filter((item) => item.trim()) })
    } catch {
      if (!controller.signal.aborted) setError(`No se pudo conectar con el servidor. ${RETRY_HINT}`)
    } finally {
      if (!controller.signal.aborted) setIsBusy(false)
    }
  }

  const replace = () => {
    const changes = Object.assign({}, ...result.conflictos.map((item) => item.valores))
    onApply(changes, result.modo)
    setResult({
      ...result,
      puestos: [...result.puestos, ...result.conflictos.map((item) => item.etiqueta)],
      conflictos: [],
    })
  }

  const keep = () => setResult({ ...result, conflictos: [] })

  return (
    <section className="clinical-card">
      <h2 className="clinical-card__header">
        <Mic className="clinical-card__icon" strokeWidth={2} aria-hidden="true" />
        Dictar o escribir la atención
      </h2>
      <div className="clinical-card__body clinical-dictation">
        <div className="clinical-field">
          <label htmlFor="clinical-dictado">Lo que se hizo en la atención</label>
          <textarea
            id="clinical-dictado"
            rows={4}
            value={text}
            onChange={(event) => {
              setError('')
              onTextChange(event.target.value)
            }}
            aria-invalid={isTooLong || error ? true : undefined}
            aria-describedby="clinical-dictado-hint clinical-dictado-count"
          />
          <p id="clinical-dictado-hint" className="clinical-field__hint">
            Para dictar, haz clic en el recuadro y presiona Windows + H. También puedes llenar los
            campos a mano.
          </p>
          <p
            id="clinical-dictado-count"
            className={isTooLong ? 'clinical-field__error' : 'clinical-field__hint'}
          >
            {length} de {DICTADO_MAXIMO} caracteres{isTooLong ? ': acorta el texto.' : ''}
          </p>
        </div>

        <button
          type="button"
          className="clinical-btn clinical-dictation__send"
          onClick={interpret}
          // aria-disabled instead of disabled so the button keeps focus.
          aria-disabled={isBlocked || undefined}
        >
          <Sparkles className="clinical-btn__icon" strokeWidth={2} aria-hidden="true" />
          {isBusy ? 'Interpretando…' : 'Completar la ficha'}
        </button>

        {error && (
          <p className="clinical-message clinical-message--error" role="alert">
            {error}
          </p>
        )}

        {/* Always mounted, so screen readers announce the result. */}
        <div role="status">
          {isBusy && <p className="clinical-sr-only">Interpretando el texto…</p>}
          {result && (
            <p className="clinical-message clinical-message--success">
              {result.puestos.length
                ? `Se completó: ${result.puestos.join(', ')}. Revisa antes de guardar.`
                : result.conflictos.length
                  ? 'Revisa antes de guardar.'
                  : 'No había nada nuevo que completar. Revisa antes de guardar.'}
            </p>
          )}
        </div>

        {result?.conflictos.length > 0 && (
          <div className="clinical-dictation__panel" role="group" aria-labelledby="clinical-dictado-conflicts">
            <p id="clinical-dictado-conflicts" className="clinical-dictation__title">
              Estos campos ya tienen contenido. ¿Reemplazarlo por lo dictado?
            </p>
            <ul>
              {result.conflictos.map((item) => (
                <li key={item.etiqueta}>
                  <strong>{item.etiqueta}:</strong> {valuesText(item.valores)}
                </li>
              ))}
            </ul>
            <div className="clinical-dictation__actions">
              <button type="button" className="clinical-btn" onClick={replace}>
                Reemplazar
              </button>
              <button type="button" className="clinical-btn" onClick={keep}>
                Conservar lo escrito
              </button>
            </div>
          </div>
        )}

        {result?.sinUbicar.length > 0 && (
          <div className="clinical-dictation__panel">
            <p className="clinical-dictation__title">Sin ubicar (anótalo a mano si corresponde):</p>
            <ul>
              {result.sinUbicar.map((item, index) => (
                <li key={`${index}-${item}`}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

export default DictadoAtencion
