import { FaWhatsapp } from 'react-icons/fa'
import { reminderLink } from '../utils/whatsappReminder'
import './WhatsAppReminder.css'

// "Recordar por WhatsApp" de una cita (agenda y tabla). `className` trae el
// estilo de botón de la vista que lo usa. No se muestra si no corresponde.
function WhatsAppReminder({ appointment, now, className, iconSize = 16 }) {
  const href = reminderLink(appointment, now)
  if (!href) return null

  const name = appointment.patient_name || 'paciente sin nombre'

  return (
    <a
      className={`whatsapp-reminder ${className}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Recordar por WhatsApp a ${name} (se abre en una pestaña nueva)`}
    >
      <FaWhatsapp size={iconSize} aria-hidden="true" />
      Recordar por WhatsApp
    </a>
  )
}

export default WhatsAppReminder
