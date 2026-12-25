// Recordatorio de una cita por WhatsApp: solo arma el enlace a wa.me, no envía
// nada. El mensaje no lleva servicio, diagnóstico ni otros datos de salud.
import { hasStarted } from './appointmentStatus'
import { formatWeekdayDate } from './schedule'

// Teléfono escrito a mano -> dígitos para wa.me, o null si no es seguro a quién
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
  const message =
    `Hola${firstName ? ` ${firstName}` : ''}, le recordamos su hora en Pasos Saludables ` +
    `el ${formatWeekdayDate(date)} a las ${time.slice(0, 5)}. ¿Nos confirma su asistencia?`

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
