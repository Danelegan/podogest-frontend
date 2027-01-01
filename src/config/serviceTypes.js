// El backend solo acepta los nombres de servicio que ya conoce, y los de estos
// tres tienen erratas. El sitio muestra el título corregido y la reserva envía
// el nombre antiguo. No corregir los valores de la derecha: deben coincidir
// letra por letra con el backend. Si se corrigen allá, este mapa se elimina.
const LEGACY_SERVICE_TYPES = {
  'Onicocriptosis Grave': 'Onicocríptosis Grave',
  'Onicocriptosis Grave (Infección)': 'Onicocríptosis Grave (Infección)',
  'Reconstrucción Ungueal': 'Reconstrucción Ungeal',
}

// Título mostrado en el sitio -> service_type que se envía al reservar.
export const toServiceType = (title) => LEGACY_SERVICE_TYPES[title] ?? title
