import assert from 'node:assert/strict'
import { test } from 'node:test'
import { leerDictado, leerProcedimientos, repartirDictado } from './dictado.js'
import { PROCEDURES } from './treatment.js'

const leer = (texto) => leerProcedimientos(texto.split('\n'), PROCEDURES)

for (const [dictado, marcar, otro] of [
  ['onicotomia', ['Onicotomía'], ''],
  ['- CURACIÓN.', ['Curación'], ''],
  ['Desbastado, onicotomía y masoterapia y reflexología.', ['Desbastado', 'Onicotomía', 'Masoterapia y reflexología'], ''],
  ['Onicotomía, curación con povidona', ['Onicotomía'], 'curación con povidona'],
  ['Procedimientos: Láser, Curación, Ortonixia', ['Curación', 'Ortonixia'], 'Láser'],
  ['Procedimientos:\nCuración\nOrtonixia', ['Curación', 'Ortonixia'], ''],
  ['Desbastado. Se aplica crema, 1,5 ml.', ['Desbastado'], 'Se aplica crema, 1,5 ml.'],
  // Frases: enteras a "Otro", sin marcar.
  ['Onicotomía en ambos pies', [], 'Onicotomía en ambos pies'],
  ['Se realiza desbastado, onicotomía', [], 'Se realiza desbastado, onicotomía'],
  ['No se hizo curación, ortonixia', [], 'No se hizo curación, ortonixia'],
  ['Ortonixia, pendiente para la próxima', [], 'Ortonixia, pendiente para la próxima'],
  ['Pendiente:\nOrtonixia\n\nCuración', ['Curación'], 'Pendiente:\nOrtonixia\n'],
]) {
  test(`dictado: ${JSON.stringify(dictado)}`, () => {
    assert.deepEqual(leer(dictado), { marcar, otro: otro.trim() })
  })
}

const dictar = (tratamiento, form) =>
  repartirDictado(
    leerDictado(
      { tratamiento_realizado: tratamiento },
      { modo: 'seguimiento', form, claves: { medicos: {} }, listas: { procedimientos: PROCEDURES } },
    ),
    form,
  )
const FORM = { diagnostico: '', procedimientos: ['Curación'], tratamiento: 'Texto escrito.' }

test('el dictado suma casillas y agrega a "Otro" sin preguntar', () => {
  const { cambios, puestos, conflictos } = dictar('Curación, onicotomía\nFresado de talones', FORM)
  assert.deepEqual(cambios, {
    procedimientos: ['Curación', 'Onicotomía'],
    tratamiento: 'Texto escrito.\nFresado de talones',
  })
  assert.deepEqual(puestos, ['Tratamiento realizado'])
  assert.deepEqual(conflictos, [])
})

test('dictar lo mismo otra vez no duplica nada', () => {
  const { cambios, puestos } = dictar('Curación\ntexto escrito', FORM)
  assert.deepEqual(cambios, {})
  assert.deepEqual(puestos, [])
})

test('el diagnóstico ya escrito se sigue preguntando', () => {
  const form = { ...FORM, diagnostico: 'Uno' }
  const { conflictos } = repartirDictado(
    leerDictado({ diagnostico: 'Otro' }, { modo: 'seguimiento', form, claves: { medicos: {} }, listas: { procedimientos: PROCEDURES } }),
    form,
  )
  assert.equal(conflictos[0].etiqueta, 'Diagnóstico')
})

const dictarAlergia = (modo, alergias) => {
  const form = { alergias }
  const leido = leerDictado(
    { antecedentes_medicos: 'Alergias: Penicilina' },
    {
      modo,
      form,
      claves: { medicos: { alergias: 'Alergias' }, sintomas: {} },
      etiquetas: {},
      listas: { procedimientos: PROCEDURES },
      recetas: [],
      edadDe: () => null,
    },
  )
  return { ...repartirDictado(leido, form), sinUbicar: leido.sinUbicar }
}

test('el dictado llena Alergias y pregunta antes de reemplazar', () => {
  assert.deepEqual(dictarAlergia('completa', '').cambios, { alergias: 'Penicilina' })
  const { cambios, conflictos } = dictarAlergia('completa', 'Látex')
  assert.deepEqual(cambios, {})
  assert.equal(conflictos[0].etiqueta, 'Alergias')
})

test('en Control la alergia dictada se muestra sin ubicar', () => {
  const { cambios, sinUbicar } = dictarAlergia('seguimiento', '')
  assert.deepEqual(cambios, {})
  assert.deepEqual(sinUbicar, ['Alergias: Penicilina (se anota en Ficha completa)'])
})
