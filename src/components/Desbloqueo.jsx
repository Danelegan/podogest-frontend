import { useEffect, useId, useRef, useState } from 'react'
import { Lock } from 'lucide-react'
import { desbloquear } from '../utils/montosApi'
import './Desbloqueo.css'

// Campo de la clave y botón "Desbloquear". No es un <form>: también se usa
// dentro de la ficha, que ya es uno (y así el navegador no ofrece guardarla).
export function ClaveForm({ onDesbloqueado, autoFocus = false }) {
  const id = useId()
  const inputRef = useRef(null)
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  const enviar = async () => {
    if (enviando) return
    if (!clave) {
      setError('Escribe la clave.')
      inputRef.current?.focus()
      return
    }
    const intento = clave
    // Se borra del estado apenas se usa.
    setClave('')
    setError('')
    setEnviando(true)
    const resultado = await desbloquear(intento)
    setEnviando(false)
    if (resultado.ok) {
      onDesbloqueado?.()
      return
    }
    setError(resultado.message)
    inputRef.current?.focus()
  }

  return (
    <div className="unlock__form">
      <label htmlFor={id} className="unlock__label">
        Clave de Ganancias
      </label>
      <div className="unlock__row">
        <input
          ref={inputRef}
          id={id}
          type="password"
          autoComplete="off"
          className="unlock__input"
          value={clave}
          onChange={(event) => setClave(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            // No debe enviar el formulario que lo contenga.
            event.preventDefault()
            enviar()
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button type="button" className="unlock__btn unlock__btn--primary" onClick={enviar} aria-disabled={enviando || undefined}>
          {enviando ? 'Desbloqueando…' : 'Desbloquear'}
        </button>
      </div>
      <div role="alert">
        {error && (
          <p id={`${id}-error`} className="unlock__error">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

// Aviso de montos protegidos. Con `abierto` muestra el campo de la clave desde
// el principio; si no, un botón "Desbloquear" que lo despliega.
export default function Protegido({ texto = 'Los cobros están protegidos', abierto = false, onDesbloqueado }) {
  const [pidiendo, setPidiendo] = useState(false)
  return (
    <div className="unlock">
      <p className="unlock__text">
        <Lock size={18} strokeWidth={2} aria-hidden="true" />
        {texto}
      </p>
      {abierto || pidiendo ? (
        <ClaveForm autoFocus={pidiendo} onDesbloqueado={onDesbloqueado} />
      ) : (
        <button type="button" className="unlock__btn" onClick={() => setPidiendo(true)}>
          Desbloquear
        </button>
      )}
    </div>
  )
}
