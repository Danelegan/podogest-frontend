// Allergies: the "Alergias: X" line of antecedentes_medicos.
export const ALLERGY_LABEL = 'Alergias'
const NO_ALLERGIES = ['no', 'ninguna', 'ninguna conocida', 'no tiene', 'sin alergias']

// Text for the notice; '' when there is nothing to warn about. Only the whole
// text counts: "no tolera la penicilina" is still a warning.
export function allergyNotice(text) {
  const allergy = (text ?? '').trim()
  return NO_ALLERGIES.includes(allergy.toLowerCase()) ? '' : allergy
}

// What the most recent earlier record with the line says ("ninguna" included).
// `records`: fichas of historial/, newest first. `copyable` (the last visit's
// data to copy) is used when those records come without antecedentes_medicos.
export function lastRecordedAllergy(records, copyable) {
  const prefix = `${ALLERGY_LABEL}: `
  for (const record of [...records, copyable]) {
    const allergy = (record?.antecedentes_medicos ?? '')
      .split('\n')
      .findLast((line) => line.startsWith(prefix))
      ?.slice(prefix.length)
      .trim()
    if (allergy) return allergy
  }
  return ''
}

// How tratamiento_realizado (one text) is read into the form and written back:
//
//   Anestesia: 1,50 ml
//   Precio: 15000                     <- only in older records
//   Procedimientos: Desbastado, Curación
//   Free text of "Otro"

// Checkboxes of "Tratamiento realizado", in the order shown and saved. Names
// can't contain commas. Removing one loses nothing: records that have it show
// it in "Otro".
export const PROCEDURES = [
  'Desbastado',
  'Limpieza y lavado por arrastre',
  'Onicotomía',
  'Extracción ungueal',
  'Deslaminado de hiperqueratosis',
  'Espiculectomía',
  'Curación',
  'Masoterapia y reflexología',
  'Levantamiento de lámina ungueal',
  'Ortonixia',
  'Reconstrucción ungueal',
]

export const ANESTHESIA_PREFIX = 'Anestesia: '
// "Precio: 15000" lines of older records are kept untouched among the lines we
// don't own, and only shown (payments replace them).
export const LEGACY_PRICE_PREFIX = 'Precio: '
export const PROCEDURES_PREFIX = 'Procedimientos: '

export const withoutUnit = (text) => text.replace(/\s*(mmHg|lpm|ml)\s*$/i, '').trim()

export const EMPTY_TREATMENT = {
  anesthesiaLine: '',
  anesthesia: '',
  keptLines: [],
  original: '',
  procedures: [],
  freeText: '',
}

// Blank lines at the start or end are not part of the text.
const trimBlankLines = (lines) => {
  let start = 0
  let end = lines.length
  while (start < end && !lines[start].trim()) start += 1
  while (end > start && !lines[end - 1].trim()) end -= 1
  return lines.slice(start, end)
}

// "Procedimientos: A, B" -> the ones with a checkbox and the rest. null when
// none has one: the line is then plain text, shown whole in "Otro".
function parseProcedures(line) {
  if (!line.startsWith(PROCEDURES_PREFIX)) return null
  const items = line
    .slice(PROCEDURES_PREFIX.length)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  const known = PROCEDURES.filter((name) => items.includes(name))
  if (!known.length) return null
  return { known, unknown: items.filter((item) => !PROCEDURES.includes(item)) }
}

// Read line by line so the free text keeps its blank lines.
export function parseTreatment(text) {
  const treatment = { ...EMPTY_TREATMENT, keptLines: [] }
  const free = []
  ;(text ?? '').split('\n').forEach((line) => {
    if (line.startsWith(ANESTHESIA_PREFIX) && !treatment.anesthesiaLine) {
      treatment.anesthesiaLine = line
      // As the form holds it: without the unit ("1,50 ml" -> "1,50").
      treatment.anesthesia = withoutUnit(line.slice(ANESTHESIA_PREFIX.length))
    } else if (line.startsWith(ANESTHESIA_PREFIX) || line.startsWith(LEGACY_PRICE_PREFIX)) {
      // Old prices (and a repeated anesthesia line) are kept exactly as they are.
      treatment.keptLines.push(line)
    } else {
      // Only the first list is read; a repeated one stays in the text.
      const procedures = treatment.procedures.length ? null : parseProcedures(line)
      if (!procedures) {
        free.push(line)
      } else {
        treatment.procedures = procedures.known
        if (procedures.unknown.length) free.push(procedures.unknown.join(', '))
      }
    }
  })
  treatment.original = text ?? ''
  treatment.freeText = trimBlankLines(free).join('\n')
  return treatment
}

const sameProcedures = (a, b) => a.length === b.length && a.every((name) => b.includes(name))

// Untouched, the text goes back exactly as it came (same order and blank
// lines); otherwise an unchanged anesthesia still keeps its original line.
// `storedAnesthesia`: the one in the form, with its unit ('' if none).
export function buildTreatment(form, storedAnesthesia, treatment) {
  if (
    form.anestesia === treatment.anesthesia &&
    form.tratamiento === treatment.freeText &&
    sameProcedures(form.procedimientos, treatment.procedures)
  ) {
    return treatment.original
  }
  const anesthesia =
    treatment.anesthesiaLine && form.anestesia === treatment.anesthesia
      ? treatment.anesthesiaLine
      : storedAnesthesia
        ? `${ANESTHESIA_PREFIX}${storedAnesthesia}`
        : ''
  const checked = PROCEDURES.filter((name) => form.procedimientos.includes(name))
  const free = trimBlankLines(form.tratamiento.split('\n'))
  return [
    ...(anesthesia ? [anesthesia] : []),
    ...treatment.keptLines,
    ...(checked.length ? [`${PROCEDURES_PREFIX}${checked.join(', ')}`] : []),
    ...free,
  ].join('\n')
}
