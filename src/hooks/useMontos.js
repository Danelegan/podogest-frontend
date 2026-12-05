import { useSyncExternalStore } from 'react'
import { estadoMontos, suscribirMontos } from '../utils/montosStore'

// { desbloqueado, venceEn, version }. Que `desbloqueado` sea false no significa
// que haya algo que ocultar: eso lo dice solo el backend.
export default function useMontos() {
  return useSyncExternalStore(suscribirMontos, estadoMontos)
}
