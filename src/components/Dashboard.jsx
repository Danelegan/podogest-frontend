import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  ChartColumn,
  ChevronDown,
  ClipboardList,
  Home,
  LogOut,
  Ticket,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import ClinicalRecordModal from './ClinicalRecordModal'
import DailyAgenda from './DailyAgenda'
import Protegido from './Desbloqueo'
import { StatusControl } from './StatusBadge'
import ClosedDaysPanel from './ClosedDaysPanel'
import EarningsCard from './EarningsCard'
import ManualAttentionModal from './ManualAttentionModal'
import OtherDayView from './OtherDayView'
import WhatsAppReminder from './WhatsAppReminder'
import WeeklySummary from './WeeklySummary'
import API_BASE_URL from '../config/api'
import useClinicClock from '../hooks/useClinicClock'
import useDayBlocks from '../hooks/useDayBlocks'
import useReloadOnReturn from '../hooks/useReloadOnReturn'
import {
  hasAppointmentDocument,
  patientFromAppointment,
  recordActionLabel,
  recordModeOf,
} from '../utils/appointmentRecord'
import { STATUS_META } from '../utils/appointmentStatus'
import { authFetch, getAccessToken, logout, SESSION_EXPIRED_MESSAGE } from '../utils/auth'
import { collectMessages, readJson } from '../utils/blocks'
import { clinicNow, formatDateString } from '../utils/clinicDate'
import { normalizeDocumentSearch } from '../utils/documentValidation'
import { panelViewFromSearch } from '../utils/panelRoutes'
import { leerRespaldo } from '../utils/respaldo'
import './Dashboard.css'
import './AppointmentActions.css'

// Vales de regalo: se descargan solo al abrir la pestaña.
const ValesPanel = lazy(() => import('./vales/ValesPanel'))

const APPOINTMENTS_URL = `${API_BASE_URL}/api/appointments/`
const BACKUP_URL = `${API_BASE_URL}/api/appointments/exportar-respaldo/`
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// Statuses with their own route under /api/appointments/{id}/; the rest are a PATCH.
const STATUS_ROUTES = { atendida: 'marcar-atendida', no_asistio: 'marcar-no-asistio' }
const STATUS_TIMEOUT_MS = 20000
const STATUS_TIMEOUT_MESSAGE =
  'No se pudo confirmar el cambio. Revisa la agenda antes de volver a intentarlo.'
const CONNECTION_MESSAGE = 'No se pudo conectar con el servidor. Inténtalo de nuevo.'

// Reads the name from Content-Disposition (exposed via CORS by the backend);
// falls back to the backend's own naming pattern.
function getBackupFileName(response) {
  const header = response.headers.get('Content-Disposition') ?? ''
  const match = header.match(/filename="?([^";]+)"?/)
  return match?.[1] ?? `respaldo_pasos_saludables_${getTodayDateString().replaceAll('-', '')}.xlsx`
}

// Today as "2026-09-25" in Chile, as the manual attention modal sees it,
// whatever the device's time zone.
function getTodayDateString() {
  return clinicNow().date
}

// "2026-09-25" -> local Date (no UTC day shift); null if it isn't a date.
function parseLocalDate(dateString) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString ?? '')
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// "2026-09-25" -> "jue, 25 sept"; adds the year when it isn't the current one
// so old records can't be mistaken for this year's.
function formatDisplayDate(dateString) {
  const date = parseLocalDate(dateString)
  if (!date) return dateString
  const options = { weekday: 'short', day: 'numeric', month: 'short' }
  if (dateString.slice(0, 4) !== getTodayDateString().slice(0, 4)) options.year = 'numeric'
  return date.toLocaleDateString('es-CL', options)
}

// "Octubre 2026" (es-CL alone would give "octubre de 2026").
function formatMonthLabel(dateString) {
  const date = parseLocalDate(dateString)
  if (!date) return 'Sin fecha'
  return `${capitalize(date.toLocaleDateString('es-CL', { month: 'long' }))} ${date.getFullYear()}`
}

// "Jueves 22".
function formatDayLabel(dateString) {
  const date = parseLocalDate(dateString)
  if (!date) return 'Sin fecha'
  return `${capitalize(date.toLocaleDateString('es-CL', { weekday: 'long' }))} ${date.getDate()}`
}

// "2026-10-22 10:30:00": sorts by date, then by time.
const sortKey = (appointment) =>
  `${appointment.appointment_date ?? ''} ${appointment.appointment_time ?? ''}`

const byDateAscending = (a, b) => sortKey(a).localeCompare(sortKey(b))
const byDateDescending = (a, b) => sortKey(b).localeCompare(sortKey(a))

// Sorted appointments -> months -> days, keeping the order they come in:
// [{ key: '2026-10', label: 'Octubre 2026', count, days: [{ key, label, appointments }] }]
function groupByMonth(appointments) {
  const months = []
  for (const appointment of appointments) {
    const dateKey = appointment.appointment_date ?? ''
    const monthKey = dateKey.slice(0, 7) || 'sin-fecha'
    let month = months.at(-1)
    if (month?.key !== monthKey) {
      month = { key: monthKey, label: formatMonthLabel(dateKey), count: 0, days: [] }
      months.push(month)
    }
    let day = month.days.at(-1)
    if (day?.key !== dateKey) {
      day = { key: dateKey, label: formatDayLabel(dateKey), appointments: [] }
      month.days.push(day)
    }
    day.appointments.push(appointment)
    month.count += 1
  }
  return months
}

const VIEWS = [
  { id: 'upcoming', label: 'Próximas' },
  { id: 'past', label: 'Pasadas' },
]

// "Pasadas" shows this many months with appointments, and as many more per click.
const PAST_MONTHS_STEP = 3

const OPEN_MONTHS_KEY = 'podogest_open_months'

// Months the user opened or closed, per view, since the current month shows
// up in both: { upcoming: { '2026-10': true }, past: { '2026-09': false } }.
// Storage may be unavailable (private mode, blocked): then start empty.
function readOpenMonths() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(OPEN_MONTHS_KEY))
    if (saved && typeof saved === 'object') {
      const isMap = (value) => value && typeof value === 'object' && !Array.isArray(value)
      const views = VIEWS.map(({ id }) => [id, isMap(saved[id]) ? saved[id] : {}])
      return Object.fromEntries(views)
    }
  } catch {
    // Unreadable: fall back to the defaults.
  }
  return { upcoming: {}, past: {} }
}

// Spreadsheet sheet with a download arrow, drawn inline to match the Excel look.
function SpreadsheetIcon() {
  return (
    <svg
      className="dashboard__backup-icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <path d="M14 3v6h6" />
      <path d="M8 13h8M8 17h3M12 13v4" />
      <path d="M17 15v5m-2-2 2 2 2-2" />
    </svg>
  )
}

function Dashboard() {
  const navigate = useNavigate()
  const location = useLocation()
  const [, setSearchParams] = useSearchParams()
  useReloadOnReturn()
  // ?vista= (atajos de la app instalada). Se lee al montar; un valor inválido se ignora.
  const [initialView] = useState(() => panelViewFromSearch(window.location.search))
  const [appointments, setAppointments] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [createdNotice, setCreatedNotice] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedAppointment, setSelectedAppointment] = useState(null)
  const [activeTab, setActiveTab] = useState(initialView && initialView !== 'bloqueos' ? initialView : 'agenda')
  const [isManualModalOpen, setIsManualModalOpen] = useState(false)
  // "Nueva atención" from an existing appointment: its patient data, copied
  // into the manual attention modal. null for a plain walk-in.
  const [newAttentionPatient, setNewAttentionPatient] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  // Status changes being saved ({ [appointmentId]: true }) and the last error
  // per appointment. One change at a time per appointment; others go on.
  const [statusBusy, setStatusBusy] = useState({})
  const [statusErrors, setStatusErrors] = useState({})
  const [statusNotice, setStatusNotice] = useState('')
  const statusBusyRef = useRef(new Set())
  // Chile time, refreshed every minute: a badge turns into the attended /
  // no-show menu once its appointment has started.
  const now = useClinicClock()
  const [isDownloading, setIsDownloading] = useState(false)
  // El respaldo respondió que los montos están protegidos: se pide la clave.
  const [isBackupLocked, setIsBackupLocked] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [view, setView] = useState('upcoming')
  const [pastMonthsShown, setPastMonthsShown] = useState(PAST_MONTHS_STEP)
  // Month to focus once "Ver meses anteriores" has rendered it.
  const focusMonthRef = useRef(null)
  const [openMonths, setOpenMonths] = useState(readOpenMonths)
  // Opened/closed while searching: kept apart so the saved state comes back
  // untouched. Any change to the search text clears it, opening everything again.
  const [searchOpen, setSearchOpen] = useState({})

  useEffect(() => {
    try {
      sessionStorage.setItem(OPEN_MONTHS_KEY, JSON.stringify(openMonths))
    } catch {
      // Storage unavailable: the state just won't outlive this page.
    }
  }, [openMonths])

  const handleLogout = async () => {
    setIsLoggingOut(true)
    await logout()
    navigate('/login')
  }

  // Bumped whenever payments or appointments may have changed: the
  // "Ganancias" card reloads its summary.
  const [earningsKey, setEarningsKey] = useState(0)
  const refreshEarnings = () => setEarningsKey((key) => key + 1)

  const handleSessionExpired = () => {
    // `from` lleva la ruta actual (con ?vista=) para volver ahí tras iniciar sesión.
    navigate('/login', {
      replace: true,
      state: { notice: SESSION_EXPIRED_MESSAGE, from: location.pathname + location.search },
    })
  }

  const openRecord = (appointment) => {
    setSelectedAppointment(appointment)
    setIsModalOpen(true)
  }

  // A modal with unsaved changes stays open when the session expires; once it
  // is closed, the user goes on to the login.
  const closeRecord = () => {
    setIsModalOpen(false)
    if (!getAccessToken()) handleSessionExpired()
  }

  const closeManualAttention = () => {
    setIsManualModalOpen(false)
    if (!getAccessToken()) handleSessionExpired()
  }

  // The walk-in endpoint returns the new appointment (its clinical record is
  // already created), so we add it to the top of the table instead of
  // refetching; "Ver Ficha" works on it right away.
  // From "Nueva atención" (newAttentionPatient set), its empty record opens
  // right away; `warning` says why it could not be marked as attended.
  const handleManualCreated = (created, { warning = '' } = {}) => {
    // Made with "Nueva atención": a follow-up, even if the answer has no origen.
    const appointment =
      newAttentionPatient && !created.origen ? { ...created, origen: 'control' } : created
    // Another day's attention doesn't show in today's agenda: say where it went.
    const date = appointment.appointment_date ?? ''
    const today = getTodayDateString()
    const whereNotice =
      date && date !== today
        ? `Atención registrada el ${formatDateString(date)}. La encontrarás en Todas las Citas, pestaña ${
            date < today ? 'Pasadas' : 'Próximas'
          }.`
        : ''
    setCreatedNotice([warning, whereNotice].filter(Boolean).join(' '))
    setAppointments((prev) => [appointment, ...prev])
    refreshEarnings()
    setIsManualModalOpen(false)
    if (newAttentionPatient) {
      // The search stays: it keeps the row of the "Nueva atención" button on
      // screen, so focus can go back to it when the record closes.
      openRecord(appointment)
      return
    }
    setSearchTerm('')
    setSearchOpen({})
  }

  const startNewAttention = (appointment) => {
    setCreatedNotice('')
    setNewAttentionPatient(patientFromAppointment(appointment))
    setIsManualModalOpen(true)
  }

  // Next control booked or cancelled from a record: add it or replace it.
  const handleControlChanged = (changed) => {
    if (changed?.id == null) return
    setAppointments((prev) =>
      prev.some((item) => item.id === changed.id)
        ? prev.map((item) => (item.id === changed.id ? changed : item))
        : [changed, ...prev],
    )
    refreshEarnings()
  }

  const setStatusError = (id, message) =>
    setStatusErrors((prev) => {
      if (!message) {
        if (!(id in prev)) return prev
        return Object.fromEntries(Object.entries(prev).filter(([key]) => key !== String(id)))
      }
      return { ...prev, [id]: message }
    })

  // Status chosen from the badge (StatusControl). Atendida / No asistió use
  // their own routes (409 when a no-show still has a record with data);
  // pendiente <-> confirmada is a PATCH. The backend answers with the updated
  // appointment, which replaces the old one. One change at a time per appointment.
  const changeStatus = async (appointment, target) => {
    const { id } = appointment
    if (statusBusyRef.current.has(id) || target === appointment.status) return
    statusBusyRef.current.add(id)
    setStatusBusy((prev) => ({ ...prev, [id]: true }))
    setStatusError(id, '')
    setStatusNotice('')

    const route = STATUS_ROUTES[target]
    const timeout = new AbortController()
    const timeoutId = setTimeout(() => timeout.abort(), STATUS_TIMEOUT_MS)
    try {
      const response = await authFetch(
        route ? `${APPOINTMENTS_URL}${id}/${route}/` : `${APPOINTMENTS_URL}${id}/`,
        route
          ? { method: 'POST', signal: timeout.signal }
          : {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: target }),
              signal: timeout.signal,
            },
      )

      if (response.status === 401) {
        handleSessionExpired()
        return
      }

      const data = await readJson(response)
      if (response.ok) {
        const status = data?.status ?? target
        setAppointments((prev) =>
          prev.map((item) => (item.id === id ? { ...item, ...(data ?? {}), status } : item)),
        )
        refreshEarnings()
        setStatusNotice(
          `${appointment.patient_name || 'Cita'}: marcada como ${(STATUS_META[status]?.label ?? status).toLowerCase()}.`,
        )
        return
      }

      setStatusError(
        id,
        collectMessages(data).join(' ') ||
          (response.status === 404
            ? 'Esta cita ya no existe. Recarga la página.'
            : `No se pudo guardar el cambio (error ${response.status}). Inténtalo de nuevo.`),
      )
    } catch {
      setStatusError(id, timeout.signal.aborted ? STATUS_TIMEOUT_MESSAGE : CONNECTION_MESSAGE)
    } finally {
      clearTimeout(timeoutId)
      statusBusyRef.current.delete(id)
      setStatusBusy((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => key !== String(id))))
    }
  }

  // Todas las citas otra vez (tras un "ya hay cita"); los errores se ignoran.
  const reloadAppointments = async () => {
    try {
      const response = await authFetch(APPOINTMENTS_URL)
      if (response.status === 401) {
        handleSessionExpired()
        return
      }
      if (!response.ok) return
      const data = await readJson(response)
      if (data) setAppointments(Array.isArray(data) ? data : (data.results ?? []))
    } catch {
      // Sin conexión: se queda lo que ya se ve.
    }
  }

  // "Bloquear otro día": vista dentro de "Agenda de hoy" con su propio día elegido.
  const [isOtherDayOpen, setIsOtherDayOpen] = useState(initialView === 'bloqueos')
  const [otherDate, setOtherDate] = useState('')
  // Un día que ya quedó atrás (pasó la medianoche) cuenta como no elegido.
  const pickedDate = isOtherDayOpen && otherDate >= now.date ? otherDate : ''
  const blockHandlers = { onSessionExpired: handleSessionExpired, onReloadAppointments: reloadAppointments }

  // Bloqueos de hoy (vista de hoy) y del día elegido (vista "otro día"): cada una
  // carga solo cuando se ve, y cada acción va atada a su fecha.
  const todayBlocks = useDayBlocks(now.date, {
    enabled: activeTab === 'agenda' && !isOtherDayOpen,
    ...blockHandlers,
  })
  const { blocks, blocksReady, blocksError, blockBusy, blockMessages, blockSlot, releaseSlot } = todayBlocks
  const otherDay = useDayBlocks(pickedDate, {
    enabled: activeTab === 'agenda' && pickedDate !== '',
    ...blockHandlers,
  })

  // Si el panel se abrió con ?vista=, la URL sigue a la pestaña actual: así una
  // recarga o volver del login cae donde estaba y no en la vista del atajo.
  const currentView = activeTab === 'agenda' && isOtherDayOpen ? 'bloqueos' : activeTab
  useEffect(() => {
    if (!initialView) return
    setSearchParams({ vista: currentView }, { replace: true })
  }, [initialView, currentView, setSearchParams])

  // Citas se releen al abrir la vista, para no trabajar con datos viejos.
  const openOtherDay = () => {
    pickedTodayRef.current = false
    setOtherDate('')
    setIsOtherDayOpen(true)
    reloadAppointments()
  }
  // Si en la vista de otro día se eligió hoy, lo de hoy pudo cambiar: al volver se
  // vuelve a leer en vez de mostrar un instante la lista anterior.
  const pickedTodayRef = useRef(false)
  const pickOtherDate = (date) => {
    if (date === now.date) pickedTodayRef.current = true
    setOtherDate(date)
  }
  const closeOtherDay = () => {
    if (pickedTodayRef.current) {
      pickedTodayRef.current = false
      todayBlocks.invalidate()
    }
    setIsOtherDayOpen(false)
    setOtherDate('')
  }

  // Al volver a hoy, el foco regresa al botón "Bloquear otro día".
  const wasOtherDayOpenRef = useRef(false)
  useEffect(() => {
    if (isOtherDayOpen) {
      wasOtherDayOpenRef.current = true
    } else if (wasOtherDayOpenRef.current) {
      wasOtherDayOpenRef.current = false
      document.getElementById('daily-agenda-other-day-button')?.focus()
    }
  }, [isOtherDayOpen])

  // After saving a record, its appointment may now have data ("Crear ficha"
  // becomes "Ver ficha"): reload that appointment. Errors are ignored; the
  // label is fixed on the next load.
  const refreshAppointment = async (id) => {
    if (id == null) return
    try {
      const response = await authFetch(`${APPOINTMENTS_URL}${id}/`)
      if (!response.ok) return
      const data = await readJson(response)
      if (data?.id == null) return
      setAppointments((prev) => prev.map((item) => (item.id === data.id ? { ...item, ...data } : item)))
    } catch {
      // Offline or aborted: keep the current label.
    }
  }

  const handleRecordSaved = () => {
    refreshEarnings()
    refreshAppointment(selectedAppointment?.id)
  }

  // Fetches the CSV with the JWT (a plain <a href> can't send it) and triggers
  // the download through a temporary object URL.
  const downloadBackup = async () => {
    setIsBackupLocked(false)
    setIsDownloading(true)
    try {
      const response = await authFetch(BACKUP_URL)

      if (response.status === 401) {
        handleSessionExpired()
        return
      }

      const result = await leerRespaldo(response)
      if (result.tipo === 'bloqueado') {
        setIsBackupLocked(true)
        return
      }
      if (result.tipo === 'error') {
        window.alert(result.message)
        return
      }

      // Re-wrap the bytes with the Excel MIME type so the browser saves an .xlsx.
      const blob = new Blob([result.bytes], { type: XLSX_MIME })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = getBackupFileName(response)
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      link.remove()
      // Give the browser a moment to start the download before freeing the blob.
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      window.alert('No se pudo conectar con el servidor.')
    } finally {
      setIsDownloading(false)
    }
  }

  // Deletes the appointment; the backend refuses with 409 if its clinical record has data.
  const deleteAppointment = async (appointment) => {
    if (
      !window.confirm(
        'Solo se pueden eliminar citas sin ficha o con la ficha vacía. Las fichas con datos clínicos se conservan. ¿Eliminar esta cita?',
      )
    )
      return

    setDeletingId(appointment.id)
    try {
      const response = await authFetch(`${APPOINTMENTS_URL}${appointment.id}/`, {
        method: 'DELETE',
      })

      if (response.status === 401) {
        handleSessionExpired()
        return
      }

      // 409: the record has clinical data; show the backend's reason and keep the row.
      if (response.status === 409) {
        const data = await response.json().catch(() => null)
        window.alert(data?.detail || `No se pudo eliminar el registro (error ${response.status}).`)
        return
      }

      // 404: someone already deleted it, so the row should go away as well.
      if (!response.ok && response.status !== 404) {
        window.alert(`No se pudo eliminar el registro (error ${response.status}).`)
        return
      }

      setAppointments((prev) => prev.filter((item) => item.id !== appointment.id))
      refreshEarnings()
    } catch {
      window.alert('No se pudo conectar con el servidor.')
    } finally {
      setDeletingId(null)
    }
  }

  useEffect(() => {
    const controller = new AbortController()

    const loadAppointments = async () => {
      try {
        const response = await authFetch(APPOINTMENTS_URL, { signal: controller.signal })

        if (response.status === 401) {
          navigate('/login', {
            replace: true,
            state: {
              notice: SESSION_EXPIRED_MESSAGE,
              from: window.location.pathname + window.location.search,
            },
          })
          return
        }

        if (!response.ok) {
          setErrorMessage(`No pudimos cargar las citas (error ${response.status}).`)
          return
        }

        const data = await response.json()
        // Support both a plain array and a paginated { results: [] } response.
        setAppointments(Array.isArray(data) ? data : data.results ?? [])
      } catch (error) {
        if (error.name === 'AbortError') return
        setErrorMessage('No se pudo conectar con el servidor.')
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    loadAppointments()
    return () => controller.abort()
  }, [navigate])

  const otherDayAppointments = useMemo(
    () =>
      appointments
        .filter((appointment) => appointment.appointment_date === pickedDate)
        .sort((a, b) => (a.appointment_time ?? '').localeCompare(b.appointment_time ?? '')),
    [appointments, pickedDate],
  )

  const normalizedSearch = searchTerm.trim().toLowerCase()
  // Documents are compared without dots, hyphens or spaces, in uppercase.
  const documentSearch = normalizeDocumentSearch(searchTerm)
  const isSearching = normalizedSearch !== ''

  // "Próximas": today onwards, soonest first. "Pasadas": before today, latest first.
  const { upcomingMonths, pastMonths } = useMemo(() => {
    const todayStr = getTodayDateString()
    const sorted = [...appointments].sort(byDateAscending)
    return {
      upcomingMonths: groupByMonth(sorted.filter((item) => (item.appointment_date ?? '') >= todayStr)),
      pastMonths: groupByMonth(sorted.filter((item) => (item.appointment_date ?? '') < todayStr).reverse()),
    }
  }, [appointments])

  // The search covers every appointment, whatever the view, latest first.
  const searchMonths = useMemo(() => {
    if (!isSearching) return []
    const matches = appointments.filter(
      (appointment) =>
        appointment.patient_name?.toLowerCase().includes(normalizedSearch) ||
        (documentSearch !== '' &&
          [appointment.document_number, appointment.rut].some((value) =>
            normalizeDocumentSearch(value).includes(documentSearch),
          )),
    )
    return groupByMonth(matches.sort(byDateDescending))
  }, [appointments, isSearching, normalizedSearch, documentSearch])

  const visibleMonths = isSearching
    ? searchMonths
    : view === 'upcoming'
      ? upcomingMonths
      : pastMonths.slice(0, pastMonthsShown)
  const hasOlderMonths = !isSearching && view === 'past' && pastMonths.length > pastMonthsShown

  // Unless the user chose otherwise, only the first month of the list is open:
  // the current one in "Próximas", the latest in "Pasadas". While searching,
  // every month with results is open.
  const shownMonths = visibleMonths.map((month, index) => ({
    ...month,
    isOpen: isSearching
      ? (searchOpen[month.key] ?? true)
      : (openMonths[view][month.key] ?? index === 0),
  }))

  const toggleMonth = (monthKey, wasOpen) => {
    if (isSearching) {
      setSearchOpen((prev) => ({ ...prev, [monthKey]: !wasOpen }))
      return
    }
    setOpenMonths((prev) => ({ ...prev, [view]: { ...prev[view], [monthKey]: !wasOpen } }))
  }

  const showOlderMonths = () => {
    focusMonthRef.current = pastMonths[pastMonthsShown]?.key ?? null
    setPastMonthsShown((count) => count + PAST_MONTHS_STEP)
  }

  // Focus the first month just added: the button may have disappeared, and
  // this tells keyboard and screen reader users where the new rows begin.
  useEffect(() => {
    if (focusMonthRef.current == null) return
    document.getElementById(`dashboard-month-${focusMonthRef.current}`)?.focus()
    focusMonthRef.current = null
  }, [pastMonthsShown])

  const resultCount = searchMonths.reduce((total, month) => total + month.count, 0)
  const tableLabel = isSearching
    ? 'Resultados de la búsqueda'
    : view === 'upcoming'
      ? 'Citas próximas'
      : 'Citas pasadas'

  const emptyMessage = isSearching
    ? `No se encontraron citas para “${searchTerm.trim()}”.`
    : view === 'upcoming'
      ? 'No hay citas próximas.'
      : 'No hay citas pasadas.'

  // Citas de hoy para la pestaña "Agenda de hoy", ordenadas por hora.
  const todayAppointments = useMemo(() => {
    const todayStr = getTodayDateString()
    return appointments
      .filter((appointment) => appointment.appointment_date === todayStr)
      .sort((a, b) => (a.appointment_time ?? '').localeCompare(b.appointment_time ?? ''))
  }, [appointments])

  return (
    <div className="dashboard">
      {/* React 19 la lleva al <head>; respaldo de la cabecera X-Robots-Tag de vercel.json. */}
      <meta name="robots" content="noindex, nofollow" />
      <header className="dashboard__header">
        <div className="dashboard__heading">
          <button type="button" className="dashboard__back" onClick={() => navigate('/')}>
            <Home size={20} aria-hidden="true" />
            Ir al sitio web
          </button>
          <div className="dashboard__brand">
            <img src="/logo_sinfondo.png" alt="" className="dashboard__logo" />
            <div>
              <p className="dashboard__eyebrow">Pasos Saludables</p>
              <h1 className="dashboard__title">Panel de Administración</h1>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="dashboard__logout"
          onClick={handleLogout}
          disabled={isLoggingOut}
        >
          <LogOut size={20} aria-hidden="true" />
          {isLoggingOut ? 'Cerrando sesión…' : 'Cerrar Sesión'}
        </button>
      </header>

      {/* Always mounted, so the notice is announced when it appears. */}
      <div className="dashboard__notice-region" role="status">
        {createdNotice && (
          <div className="dashboard__notice">
            <p className="dashboard__notice-text">{createdNotice}</p>
            <button
              type="button"
              className="dashboard__notice-close"
              onClick={() => setCreatedNotice('')}
              aria-label="Cerrar aviso"
              title="Cerrar aviso"
            >
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Status changed from a badge (pendiente / confirmada / atendida / no
          asistió), in the agenda or the table. Always mounted, so it is
          announced; the badge already shows the change. */}
      <p className="dashboard__sr-only" role="status">
        {statusNotice}
      </p>

      <EarningsCard refreshKey={earningsKey} />

      <div className="dashboard__tabs" role="tablist" aria-label="Secciones del panel">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'agenda'}
          aria-label="Agenda de hoy"
          className={`dashboard__tab ${activeTab === 'agenda' ? 'dashboard__tab--active' : ''}`}
          onClick={() => setActiveTab('agenda')}
        >
          <span className="dashboard__tab-icon"><CalendarDays size={20} aria-hidden="true" /></span>
          <span className="dashboard__tab-long">Agenda de hoy</span>
          <span className="dashboard__tab-short">Hoy</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'citas'}
          aria-label="Todas las Citas"
          className={`dashboard__tab ${activeTab === 'citas' ? 'dashboard__tab--active' : ''}`}
          onClick={() => setActiveTab('citas')}
        >
          <span className="dashboard__tab-icon"><ClipboardList size={20} aria-hidden="true" /></span>
          <span className="dashboard__tab-long">Todas las Citas</span>
          <span className="dashboard__tab-short">Citas</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'cerrados'}
          aria-label="Días cerrados"
          className={`dashboard__tab ${activeTab === 'cerrados' ? 'dashboard__tab--active' : ''}`}
          onClick={() => setActiveTab('cerrados')}
        >
          <span className="dashboard__tab-icon"><CalendarOff size={20} aria-hidden="true" /></span>
          <span className="dashboard__tab-long">Días cerrados</span>
          <span className="dashboard__tab-short">Cerrados</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'resumen'}
          className={`dashboard__tab ${activeTab === 'resumen' ? 'dashboard__tab--active' : ''}`}
          onClick={() => setActiveTab('resumen')}
        >
          <span className="dashboard__tab-icon"><ChartColumn size={20} aria-hidden="true" /></span>
          Resumen
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'vales'}
          className={`dashboard__tab ${activeTab === 'vales' ? 'dashboard__tab--active' : ''}`}
          onClick={() => setActiveTab('vales')}
        >
          <span className="dashboard__tab-icon"><Ticket size={20} aria-hidden="true" /></span>
          Vales
        </button>
      </div>

      {activeTab === 'cerrados' && <ClosedDaysPanel onSessionExpired={handleSessionExpired} />}

      {activeTab === 'resumen' && <WeeklySummary onSessionExpired={handleSessionExpired} />}

      {activeTab === 'vales' && (
        <Suspense fallback={<p className="dashboard__message">Cargando vales...</p>}>
          <ValesPanel onSessionExpired={handleSessionExpired} />
        </Suspense>
      )}

      {activeTab === 'agenda' &&
        (isLoading ? (
          <p className="dashboard__message">Cargando citas...</p>
        ) : errorMessage ? (
          <p className="dashboard__error" role="alert">
            {errorMessage}
          </p>
        ) : (
          isOtherDayOpen ? (
            <OtherDayView
              today={now.date}
              date={pickedDate}
              onDateChange={pickOtherDate}
              onBack={closeOtherDay}
              refreshKey={otherDay.changeCount}
              onSessionExpired={handleSessionExpired}
              renderAgenda={(closedReason, isCheckingClosed) => (
                <DailyAgenda
                  isOtherDay
                  date={pickedDate}
                  closedReason={closedReason}
                  isCheckingClosed={isCheckingClosed}
                  announcement={otherDay.announcement}
                  appointments={otherDayAppointments}
                  onOpenRecord={openRecord}
                  now={now}
                  onChangeStatus={changeStatus}
                  onNewAttention={startNewAttention}
                  statusBusy={statusBusy}
                  statusErrors={statusErrors}
                  blocks={otherDay.blocks}
                  blocksReady={otherDay.blocksReady}
                  blocksError={otherDay.blocksError}
                  blockBusy={otherDay.blockBusy}
                  blockMessages={otherDay.blockMessages}
                  onBlockSlot={otherDay.blockSlot}
                  onReleaseSlot={otherDay.releaseSlot}
                />
              )}
            />
          ) : (
          <DailyAgenda
            appointments={todayAppointments}
            onOpenRecord={openRecord}
            now={now}
            onChangeStatus={changeStatus}
            onNewAttention={startNewAttention}
            statusBusy={statusBusy}
            statusErrors={statusErrors}
            blocks={blocks}
            blocksReady={blocksReady}
            blocksError={blocksError}
            blockBusy={blockBusy}
            blockMessages={blockMessages}
            onBlockSlot={blockSlot}
            onReleaseSlot={releaseSlot}
            onOpenOtherDay={openOtherDay}
          />
          )
        ))}

      {activeTab === 'citas' &&
        (isLoading ? (
          <p className="dashboard__message">Cargando citas...</p>
        ) : errorMessage ? (
          <p className="dashboard__error" role="alert">
            {errorMessage}
          </p>
        ) : (
          <>
            <div className="dashboard__toolbar">
              {appointments.length > 0 && (
                <div className="dashboard__segmented" role="group" aria-label="Mostrar citas">
                  {VIEWS.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      className={`dashboard__segment${view === id ? ' dashboard__segment--active' : ''}`}
                      aria-pressed={view === id}
                      // The search ignores the view, so the selector rests meanwhile.
                      disabled={isSearching}
                      onClick={() => setView(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="dashboard__new-attention"
                onClick={() => {
                  setCreatedNotice('')
                  setNewAttentionPatient(null)
                  setIsManualModalOpen(true)
                }}
              >
                <UserPlus size={18} aria-hidden="true" />
                Nueva atención manual
              </button>
              <button
                type="button"
                className="dashboard__backup"
                onClick={downloadBackup}
                disabled={isDownloading}
              >
                <SpreadsheetIcon />
                {isDownloading ? 'Descargando...' : 'Descargar Respaldo Excel'}
              </button>
            </div>
            {isBackupLocked && (
              <div className="dashboard__backup-lock">
                <Protegido
                  texto="El respaldo incluye montos. Desbloquea para descargarlo."
                  abierto
                  onDesbloqueado={downloadBackup}
                />
                <button type="button" className="dashboard__more" onClick={() => setIsBackupLocked(false)}>
                  Cancelar
                </button>
              </div>
            )}
            {appointments.length === 0 ? (
              <p className="dashboard__message">No hay citas registradas.</p>
            ) : (
              <>
                <input
                  type="text"
                  className="dashboard__search"
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value)
                    setSearchOpen({})
                  }}
                  placeholder="Buscar por nombre o documento..."
                  aria-label="Buscar por nombre o documento"
                />
                {/* Always mounted, so the change is announced. */}
                <p className="dashboard__search-note" role="status">
                  {isSearching
                    ? `${resultCount} ${resultCount === 1 ? 'cita encontrada' : 'citas encontradas'} entre todas las citas.`
                    : ''}
                </p>
                {visibleMonths.length === 0 ? (
                  <p className="dashboard__message">{emptyMessage}</p>
                ) : (
                  <div className="dashboard__table-wrapper">
                    <table className="dashboard__table" aria-label={tableLabel}>
                      <thead>
                        <tr>
                          <th scope="col">Paciente</th>
                          <th scope="col" className="dashboard__col-date">Cita</th>
                          <th scope="col">Contacto</th>
                          <th scope="col" className="dashboard__col-status">Estado</th>
                          <th scope="col" className="dashboard__col-actions">Acciones</th>
                        </tr>
                      </thead>
                      {/* One tbody per month, so its sticky header stays within it.
                          A closed month keeps only its header row. */}
                      {shownMonths.map((month) => (
                        <tbody key={month.key} id={`dashboard-month-body-${month.key}`}>
                          <tr>
                            <th className="dashboard__month" colSpan={5} scope="rowgroup">
                              <button
                                id={`dashboard-month-${month.key}`}
                                type="button"
                                className="dashboard__month-toggle"
                                aria-expanded={month.isOpen}
                                aria-controls={`dashboard-month-body-${month.key}`}
                                onClick={() => toggleMonth(month.key, month.isOpen)}
                              >
                                <ChevronDown
                                  className="dashboard__month-icon"
                                  size={18}
                                  aria-hidden="true"
                                />
                                <span>
                                  {month.label}
                                  <span className="dashboard__month-count">
                                    {' · '}
                                    {month.count} {month.count === 1 ? 'cita' : 'citas'}
                                  </span>
                                </span>
                              </button>
                            </th>
                          </tr>
                          {month.isOpen && month.days.map((day) => (
                            <Fragment key={day.key}>
                              <tr>
                                <th className="dashboard__day" colSpan={5}>
                                  {day.key ? <time dateTime={day.key}>{day.label}</time> : day.label}
                                </th>
                              </tr>
                              {day.appointments.map((appointment) => (
                                <tr key={appointment.id} className="dashboard__row">
                                  {/* Row header: screen readers name each cell after the patient. */}
                                  <th scope="row" className="dashboard__cell-patient">
                                    <span className="dashboard__lines">
                                      <span id={`dashboard-patient-${appointment.id}`} className="dashboard__name">
                                        {appointment.patient_name}
                                      </span>
                                      <span className="dashboard__secondary dashboard__cell-mono">
                                        {appointment.document_display || appointment.rut}
                                      </span>
                                      {appointment.document_review === 'rut_invalido' && (
                                        <span
                                          className="dashboard__review"
                                          title="El RUT guardado en esta cita no es válido. Confírmalo con el paciente."
                                        >
                                          RUT por revisar
                                          <span className="dashboard__sr-only">
                                            : el RUT guardado no es válido, confírmalo con el paciente
                                          </span>
                                        </span>
                                      )}
                                    </span>
                                  </th>
                                  <td data-label="Cita">
                                    <span className="dashboard__lines">
                                      <time dateTime={appointment.appointment_date}>
                                        {formatDisplayDate(appointment.appointment_date)}
                                      </time>
                                      <span className="dashboard__secondary dashboard__cell-mono">
                                        {appointment.appointment_time?.slice(0, 5)}
                                      </span>
                                      {appointment.control_de != null && (
                                        <span className="dashboard__tag">Control</span>
                                      )}
                                    </span>
                                  </td>
                                  <td data-label="Contacto">
                                    <span className="dashboard__lines">
                                      <span className="dashboard__cell-mono">{appointment.phone}</span>
                                      {appointment.email && (
                                        <span
                                          className="dashboard__secondary dashboard__email"
                                          title={appointment.email}
                                        >
                                          {appointment.email}
                                        </span>
                                      )}
                                      {appointment.confirmation_failed_at && !appointment.confirmation_sent_at && (
                                        <span className="dashboard__mail-failed">Correo no enviado</span>
                                      )}
                                    </span>
                                  </td>
                                  <td data-label="Estado">
                                    <StatusControl
                                      appointment={appointment}
                                      now={now}
                                      onChange={(newStatus) => changeStatus(appointment, newStatus)}
                                      isBusy={Boolean(statusBusy[appointment.id])}
                                      describedBy={
                                        statusErrors[appointment.id]
                                          ? `dashboard-patient-${appointment.id} dashboard-status-error-${appointment.id}`
                                          : `dashboard-patient-${appointment.id}`
                                      }
                                    />
                                  </td>
                                  <td className="dashboard__cell-actions">
                                    {statusErrors[appointment.id] && (
                                      <p
                                        id={`dashboard-status-error-${appointment.id}`}
                                        className="dashboard__status-error"
                                        role="alert"
                                      >
                                        {statusErrors[appointment.id]}
                                      </p>
                                    )}
                                    <div className="dashboard__actions">
                                      <button
                                        type="button"
                                        className="dashboard__action"
                                        onClick={() => openRecord(appointment)}
                                      >
                                        {recordActionLabel(appointment)}
                                      </button>
                                      {hasAppointmentDocument(appointment) && (
                                        <button
                                          type="button"
                                          className="dashboard__action dashboard__action--secondary"
                                          onClick={() => startNewAttention(appointment)}
                                          aria-describedby={`dashboard-patient-${appointment.id}`}
                                        >
                                          <CalendarPlus size={14} aria-hidden="true" />
                                          Nueva atención
                                        </button>
                                      )}
                                      <WhatsAppReminder
                                        appointment={appointment}
                                        now={now}
                                        className="dashboard__action dashboard__action--secondary"
                                        iconSize={14}
                                      />
                                      <button
                                        type="button"
                                        className="dashboard__action dashboard__action--danger"
                                        onClick={() => deleteAppointment(appointment)}
                                        disabled={deletingId === appointment.id}
                                      >
                                        <Trash2 size={14} aria-hidden="true" />
                                        {deletingId === appointment.id ? 'Eliminando...' : 'Eliminar'}
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </Fragment>
                          ))}
                        </tbody>
                      ))}
                    </table>
                  </div>
                )}
                {hasOlderMonths && (
                  <button type="button" className="dashboard__more" onClick={showOlderMonths}>
                    Ver meses anteriores
                  </button>
                )}
              </>
            )}
          </>
        ))}

      <ManualAttentionModal
        isOpen={isManualModalOpen}
        onClose={closeManualAttention}
        onCreated={handleManualCreated}
        onSessionExpired={handleSessionExpired}
        initialPatient={newAttentionPatient}
        pastOnly={newAttentionPatient != null}
        seguimiento={newAttentionPatient != null}
      />

      <ClinicalRecordModal
        key={selectedAppointment?.id}
        isOpen={isModalOpen}
        onClose={closeRecord}
        onSessionExpired={handleSessionExpired}
        onControlChanged={handleControlChanged}
        onSaved={handleRecordSaved}
        appointmentId={selectedAppointment?.id}
        appointment={selectedAppointment}
        mode={recordModeOf(selectedAppointment)}
      />
    </div>
  )
}

export default Dashboard
