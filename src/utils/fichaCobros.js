// Reglas de los cobros de una ficha mientras los montos están protegidos.

const LINEA_PRECIO = /^\s*precio\s*:.*\d/i

export const esLineaDePrecio = (linea) => LINEA_PRECIO.test(linea)

export const sinLineasDePrecio = (texto) =>
  texto
    .split('\n')
    .filter((linea) => !esLineaDePrecio(linea))
    .join('\n')

// La clave `pagos` solo va si el formulario cargó los pagos de verdad
// (`cargados`). En una ficha nueva sin pagos escritos tampoco va: si la cita ya
// tenía ficha, una lista vacía borraría sus cobros.
export function campoPagos({ cargados, esNueva, filas }) {
  if (!cargados || (esNueva && filas.length === 0)) return {}
  return { pagos: filas.map((fila) => ({ medio: fila.medio, monto: Number(fila.monto) })) }
}

// Ficha cargada protegida que ahora llega con montos: se conserva lo que la
// persona editó (comparado con `base`, lo cargado antes) y el resto, incluidos
// los pagos, sale de la respuesta nueva.
export function fusionarCobros({ base, actual, fresco, sinCambios }) {
  const fusion = Object.fromEntries(
    Object.keys(fresco).map((campo) => [
      campo,
      campo === 'pagos' || sinCambios(actual, base, campo) ? fresco[campo] : actual[campo],
    ]),
  )
  // Un precio escrito a mano que la vista protegida no traía no debe perderse
  // porque la persona editó el tratamiento.
  if (fusion.tratamiento !== fresco.tratamiento) {
    const faltantes = fresco.tratamiento
      .split('\n')
      .filter((linea) => esLineaDePrecio(linea) && !fusion.tratamiento.includes(linea))
    if (faltantes.length) fusion.tratamiento = [fusion.tratamiento, ...faltantes].join('\n')
  }
  return fusion
}
