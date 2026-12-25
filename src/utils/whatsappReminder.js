// Recordatorio de una cita por WhatsApp: solo arma el enlace a WhatsApp, no envía
// nada. El mensaje no lleva servicio, diagnóstico ni otros datos de salud.
import { hasStarted } from './appointmentStatus'
import { formatWeekdayDate } from './schedule'

// Teléfono escrito a mano -> dígitos para WhatsApp, o null si no es seguro a quién
// se le escribiría.
// - Sin "+": solo celulares chilenos, "9XXXXXXXX" o "569XXXXXXXX".
// - Con "+56": 56 y 9 dígitos. Con otro "+": número extranjero, tal cual.
export function toWhatsAppNumber(phone) {
  const compact = String(phone ?? '').replace(/[\s()-]/g, '')
  if (!/^\+?\d+$/.test(compact)) return null

  if (!compact.startsWith('+')) {
    if (/^9\d{8}$/.test(compact)) return `56${compact}`
    return /^569\d{8}$/.test(compact) ? compact : null
  }

  const digits = compact.slice(1)
  if (digits.startsWith('56')) return /^56[2-9]\d{8}$/.test(digits) ? digits : null
  // "+912345678" parece un celular chileno sin el 56, no un número extranjero.
  if (/^9\d{8}$/.test(digits)) return null
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null
}

// Enlace con el mensaje escrito, o null si la cita no admite recordatorio:
// solo pendientes o confirmadas que aún no empiezan (`now` de clinicNow()).
export function reminderLink(appointment, now) {
  const { status, appointment_date: date, appointment_time: time } = appointment ?? {}
  if (status !== 'pendiente' && status !== 'confirmada') return null
  if (!date || !time || hasStarted(appointment, now)) return null
  const number = toWhatsAppNumber(appointment.phone)
  if (!number) return null

  const [firstName] = String(appointment.patient_name ?? '').trim().split(/\s+/)
  // Los saltos de línea son parte del mensaje; *…* es negrita en WhatsApp.
  const message = [
    `Hola${firstName ? ` ${firstName}` : ''} 👋`,
    '',
    'Le recordamos su hora en *Pasos Saludables* 🦶',
    '',
    `📅 ${formatWeekdayDate(date)}`,
    `🕐 ${time.slice(0, 5)}`,
    '',
    '¿Nos confirma su asistencia? ✅',
    '¡Le esperamos! 😊',
  ].join('\n')

  return `https://api.whatsapp.com/send?phone=${number}&text=${encodeURIComponent(message)}`
}
