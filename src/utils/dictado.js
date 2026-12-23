// Reglas del dictado: cómo la respuesta de interpretar/ llega a los campos del
// formulario. No toca contacto (nombre, teléfono, correo), dibujo ni cobros.
import { esLineaDePrecio } from './fichaCobros'

export const DICTADO_MAXIMO = 3000

// Para comparar sin mayúsculas ni tildes ("cancer" = "Cáncer").
const plano = (texto) =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()
const buscar = (opciones, valor) => opciones.find((opcion) => plano(opcion) === plano(valor))
const texto = (valor) => (valor == null ? '' : String(valor).trim())

// Líneas "Clave: valor" -> { campo: valor }; las demás van a `otras`.
function leerLineas(bloque, claves) {
  const campos = {}
  const otras = []
  texto(bloque)
    .split('\n')
    .forEach((linea) => {
      const separador = linea.indexOf(':')
      const etiqueta = separador > 0 ? plano(linea.slice(0, separador)) : ''
      const campo = Object.keys(claves).find((clave) => plano(claves[clave]) === etiqueta)
      const valor = linea.slice(separador + 1).trim()
      if (campo && valor) campos[campo] = valor
      else if (linea.trim()) otras.push(linea.trim())
    })
  return { campos, otras }
}

// Las medidas como las guarda el formulario (solo números); null si no calzan.
const MEDIDAS = {
  presion: (valor) => {
    const partes = /^(\d+)\s*\/\s*(\d+)\s*(mmhg)?$/i.exec(valor)
    return partes && { presionSistolica: partes[1], presionDiastolica: partes[2] }
  },
  frecuenciaCardiaca: (valor) => {
    const partes = /^(\d+)\s*(lpm)?$/i.exec(valor)
    return partes && { frecuenciaCardiaca: partes[1] }
  },
  pulso: (valor) => {
    const partes = /^(\d+)\s*(lpm)?$/i.exec(valor)
    return partes && { pulso: partes[1] }
  },
  anestesia: (valor) => {
    const partes = /^(\d+([.,]\d{1,2})?)\s*(ml)?$/i.exec(valor)
    return partes && { anestesia: partes[1].replace('.', ',') }
  },
}

// Los campos de la respuesta -> lo que se puede poner en el formulario:
//  entradas: { etiqueta, valores, ocupado? } de campos de un solo valor
//  casillas: { etiqueta, campo, marcar } que se suman a las ya marcadas
//  sinUbicar: lo que no tiene dónde ir, para anotarlo a mano
export function leerDictado(
  campos,
  { modo, form, claves, etiquetas, listas, recetas, recetaOtro, edadDe },
) {
  const entradas = []
  const casillas = []
  const sinUbicar = []
  const completa = modo === 'completa'

  const poner = (etiqueta, valores, ocupado) => {
    if (Object.values(valores).some(Boolean)) entradas.push({ etiqueta, valores, ocupado })
  }
  const marcar = (etiqueta, campo, pedidas, opciones) => {
    const conocidas = []
    pedidas.forEach((pedida) => {
      const opcion = buscar(opciones, pedida)
      if (opcion) conocidas.push(opcion)
      else sinUbicar.push(`${etiqueta}: ${pedida}`)
    })
    if (conocidas.length) casillas.push({ etiqueta, campo, marcar: [...new Set(conocidas)] })
  }
  const separar = (valor) => valor.split(',').map((item) => item.trim()).filter(Boolean)

  poner('Diagnóstico', { diagnostico: texto(campos.diagnostico) })

  const libre = []
  texto(campos.tratamiento_realizado)
    .split('\n')
    .forEach((linea) => {
      const anestesia = /^\s*anestesia\s*:\s*(.*)$/i.exec(linea)
      if (esLineaDePrecio(linea)) {
        // Los cobros se escriben solo en Pagos.
        sinUbicar.push(linea.trim())
      } else if (anestesia) {
        const valores = completa ? MEDIDAS.anestesia(anestesia[1].trim()) : null
        if (valores) poner('Anestesia', valores)
        else sinUbicar.push(linea.trim())
      } else {
        libre.push(linea)
      }
    })
  poner('Tratamiento realizado', { tratamiento: libre.join('\n').trim() })

  if (!completa) return { entradas, casillas, sinUbicar }

  const medicos = leerLineas(campos.antecedentes_medicos, claves.medicos)
  sinUbicar.push(...medicos.otras)
  Object.entries(medicos.campos).forEach(([campo, valor]) => {
    const etiqueta = claves.medicos[campo]
    if (campo === 'consume' || campo === 'familiares') {
      marcar(etiqueta, campo, separar(valor), listas[campo])
    } else if (MEDIDAS[campo]) {
      const valores = MEDIDAS[campo](valor)
      if (valores) poner(etiqueta, valores)
      else sinUbicar.push(`${etiqueta}: ${valor}`)
    } else if (listas[campo]) {
      const opcion = buscar(listas[campo], valor)
      if (opcion) poner(etiqueta, { [campo]: opcion })
      else sinUbicar.push(`${etiqueta}: ${valor}`)
    } else {
      poner(etiqueta, { [campo]: valor })
    }
  })

  const sintomas = leerLineas(campos.sintomas, claves.sintomas)
  if (sintomas.campos.problemas) {
    marcar('Problemas', 'problemas', separar(sintomas.campos.problemas), listas.problemas)
  }
  // Lo que venga sin clave es un problema más: va a "Otros".
  poner(etiquetas.otros, {
    otros: [sintomas.campos.otros, ...sintomas.otras].filter(Boolean).join('. '),
  })

  poner(etiquetas.observaciones, { observaciones: texto(campos.observaciones) })
  poner(etiquetas.direccion, { direccion: texto(campos.direccion) })

  const nacimiento = texto(campos.fecha_nacimiento)
  const edad = texto(campos.edad)
  if (edadDe(nacimiento) != null) {
    // Una edad ya escrita que no calza con la fecha también se pregunta.
    poner(etiquetas.nacimiento, { nacimiento }, (actual) =>
      actual.nacimiento ? true : Boolean(actual.edad) && actual.edad !== String(edadDe(nacimiento)),
    )
  } else {
    if (nacimiento) sinUbicar.push(`${etiquetas.nacimiento}: ${nacimiento}`)
    if (/^\d+$/.test(edad)) {
      // Con fecha de nacimiento, la edad se calcula sola.
      if (!form.nacimiento) poner(etiquetas.edad, { edad })
      else if (String(edadDe(form.nacimiento)) !== edad) sinUbicar.push(`${etiquetas.edad}: ${edad}`)
    }
  }

  const medicamentos = Array.isArray(campos.receta_medicamentos) ? campos.receta_medicamentos : []
  const otro = texto(campos.receta_otro)
  const codigos = [...medicamentos, ...(otro ? [recetaOtro] : [])]
  const conocidos = codigos.filter((codigo) => recetas.includes(codigo))
  sinUbicar.push(...codigos.filter((codigo) => !recetas.includes(codigo)).map((c) => `Receta: ${c}`))
  if (conocidos.length) {
    casillas.push({ etiqueta: 'Receta', campo: 'receta', marcar: [...new Set(conocidos)] })
  }
  poner(etiquetas.recetaOtro, { recetaOtro: otro })
  poner(etiquetas.indicaciones, { indicaciones: texto(campos.receta_indicaciones) })

  return { entradas, casillas, sinUbicar }
}

// Separa lo que se puede poner ya (campos vacíos y casillas nuevas) de lo que
// reemplazaría algo escrito y hay que preguntar.
export function repartirDictado({ entradas, casillas }, form) {
  const cambios = {}
  const puestos = []
  const conflictos = []

  entradas.forEach((entrada) => {
    const pares = Object.entries(entrada.valores)
    if (pares.every(([campo, valor]) => form[campo].trim() === valor)) return
    const ocupado = entrada.ocupado
      ? entrada.ocupado(form)
      : pares.some(([campo]) => form[campo].trim() !== '')
    if (ocupado) {
      conflictos.push(entrada)
    } else {
      Object.assign(cambios, entrada.valores)
      puestos.push(entrada.etiqueta)
    }
  })

  casillas.forEach(({ etiqueta, campo, marcar }) => {
    const nuevas = marcar.filter((opcion) => !form[campo].includes(opcion))
    if (!nuevas.length) return
    cambios[campo] = [...form[campo], ...nuevas]
    puestos.push(etiqueta)
  })

  return { cambios, puestos, conflictos }
}
