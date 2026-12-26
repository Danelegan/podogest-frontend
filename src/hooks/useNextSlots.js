import { useEffect, useState } from 'react'
import API_BASE_URL from '../config/api'
import { clinicNow } from '../utils/clinicDate'
import { fetchClosedDays } from '../utils/closedDays'
import {
  addDays,
  isExactSlotBusy,
  isSlotPast,
  monthKey,
  monthOf,
  parseBusySlots,
  slotsForDate,
} from '../utils/schedule'

const BUSY_SLOTS_URL = `${API_BASE_URL}/api/appointments/horarios-ocupados/`

// Se busca en las próximas dos semanas y se muestran dos días con tres horas.
const DAYS_AHEAD = 14
const MAX_DAYS = 2
const MAX_TIMES = 3

// Sin respuesta en este tiempo, el hero muestra el botón "Reservar hora".
const WAIT_MS = 8000

async function loadNextSlots(signal) {
  const now = clinicNow()
  const firstMonth = monthOf(now.date)
  const lastMonth = monthOf(addDays(now.date, DAYS_AHEAD))
  const months = monthKey(firstMonth) === monthKey(lastMonth) ? [firstMonth] : [firstMonth, lastMonth]

  // Si falla cualquiera de las dos consultas no se ofrece ninguna hora: podría
  // estar tomada o caer en feriado.
  const [busySlots, ...closedByMonth] = await Promise.all([
    fetch(BUSY_SLOTS_URL, { signal }).then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      if (!Array.isArray(data)) throw new Error('Respuesta inesperada')
      return parseBusySlots(data)
    }),
    ...months.map(fetchClosedDays),
  ])
  const closedDays = Object.assign({}, ...closedByMonth)

  const days = []
  for (let offset = 0; offset <= DAYS_AHEAD && days.length < MAX_DAYS; offset += 1) {
    const date = addDays(now.date, offset)
    if (date in closedDays) continue
    const times = slotsForDate(date)
      .filter((time) => !isSlotPast(date, time, now) && !isExactSlotBusy(busySlots, date, time))
      .slice(0, MAX_TIMES)
    if (times.length) days.push({ date, times })
  }
  return days
}

// Próximas horas libres: { status: 'loading' | 'ready' | 'unavailable', days }.
// Con `paused` (reserva abierta) no consulta; al cerrarla vuelve a pedirlas, y
// también al volver a la pestaña. Mientras tanto se siguen viendo las anteriores.
export function useNextSlots(paused) {
  const [state, setState] = useState({ status: 'loading', days: [] })

  useEffect(() => {
    if (paused) return undefined
    let isActive = true
    let controller = null
    let timer = null

    const load = () => {
      controller?.abort()
      clearTimeout(timer)
      const current = new AbortController()
      controller = current

      const finish = (days) => {
        if (!isActive || controller !== current) return
        clearTimeout(timer)
        controller = null
        setState({ status: days.length ? 'ready' : 'unavailable', days })
      }
      timer = setTimeout(() => {
        finish([])
        current.abort()
      }, WAIT_MS)
      loadNextSlots(current.signal).then(finish, () => finish([]))
    }

    const handleVisibility = () => {
      if (!document.hidden) load()
    }

    load()
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      isActive = false
      clearTimeout(timer)
      controller?.abort()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [paused])

  return state
}
