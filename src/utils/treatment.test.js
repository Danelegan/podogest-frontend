import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allergyNotice, buildTreatment, lastRecordedAllergy, parseTreatment, PROCEDURES } from './treatment.js'

// Lo que queda en el formulario al abrir una ficha con ese texto.
const abrir = (texto) => {
  const treatment = parseTreatment(texto)
  return {
    treatment,
    form: {
      anestesia: treatment.anesthesia,
      procedimientos: treatment.procedures,
      tratamiento: treatment.freeText,
    },
  }
}
const guardar = ({ treatment, form }, cambios = {}) => {
  const final = { ...form, ...cambios }
  return buildTreatment(final, final.anestesia ? `${final.anestesia} ml` : '', treatment)
}

test('guardar y volver a leer: casillas en orden, anestesia y "Otro" con varias líneas', () => {
  const texto = guardar(abrir(''), {
    anestesia: '1,50',
    procedimientos: ['Onicotomía', 'Desbastado'],
    tratamiento: 'Fresado de talones\n\nSin sangrado',
  })
  assert.equal(
    texto,
    'Anestesia: 1,50 ml\nProcedimientos: Desbastado, Onicotomía\nFresado de talones\n\nSin sangrado',
  )
  const { form } = abrir(texto)
  assert.equal(form.anestesia, '1,50')
  assert.deepEqual(form.procedimientos, ['Desbastado', 'Onicotomía'])
  assert.equal(form.tratamiento, 'Fresado de talones\n\nSin sangrado')
})

test('las 11 casillas se guardan y se leen', () => {
  assert.equal(PROCEDURES.length, 11)
  const texto = guardar(abrir(null), { procedimientos: [...PROCEDURES] })
  assert.deepEqual(abrir(texto).form.procedimientos, PROCEDURES)
  assert.equal(abrir(texto).form.tratamiento, '')
})

test('sin tocar el tratamiento, el texto vuelve idéntico', () => {
  for (const texto of [
    '',
    'Onicotomía y fresado',
    '\n  Texto antiguo \n\nAnestesia: 2 ml\nPrecio: 15000\n\notra línea\n',
    'Procedimientos: Ortonixia, Desbastado\nOtro texto',
    'Texto antes\nProcedimientos: Curación, Láser,  Ortonixia\nAnestesia: 1,5 ml',
    'Procedimientos: Curación\nProcedimientos: Ortonixia',
  ]) {
    assert.equal(guardar(abrir(texto)), texto)
  }
})

test('marcar y desmarcar no cuenta como cambio', () => {
  const ficha = abrir('Procedimientos: Ortonixia, Desbastado')
  assert.equal(
    guardar(ficha, { procedimientos: ['Ortonixia', 'Desbastado'] }),
    'Procedimientos: Ortonixia, Desbastado',
  )
})

test('una ficha antigua muestra su texto en "Otro" y no marca nada', () => {
  const { form } = abrir('Onicotomía, curación\nDesbastado')
  assert.deepEqual(form.procedimientos, [])
  assert.equal(form.tratamiento, 'Onicotomía, curación\nDesbastado')
})

test('al editar se conservan la anestesia, el precio antiguo y el texto', () => {
  const ficha = abrir('Anestesia: 2 ml.\nPrecio: 15000\nAnestesia: 3 ml\nTexto antiguo')
  assert.equal(
    guardar(ficha, { procedimientos: ['Curación'] }),
    'Anestesia: 2 ml.\nPrecio: 15000\nAnestesia: 3 ml\nProcedimientos: Curación\nTexto antiguo',
  )
})

test('nombres conocidos y desconocidos: marca los conocidos y deja los otros en "Otro"', () => {
  const ficha = abrir('Procedimientos: Curación, Láser, Ortonixia, Parafina\nTexto')
  assert.deepEqual(ficha.form.procedimientos, ['Curación', 'Ortonixia'])
  assert.equal(ficha.form.tratamiento, 'Láser, Parafina\nTexto')

  const texto = guardar(ficha, { procedimientos: ['Curación', 'Ortonixia', 'Desbastado'] })
  assert.equal(texto, 'Procedimientos: Desbastado, Curación, Ortonixia\nLáser, Parafina\nTexto')
  assert.deepEqual(abrir(texto).form.procedimientos, ['Desbastado', 'Curación', 'Ortonixia'])
  assert.equal(abrir(texto).form.tratamiento, 'Láser, Parafina\nTexto')
})

test('una línea con solo nombres desconocidos queda entera en "Otro"', () => {
  const ficha = abrir('Procedimientos: Láser')
  assert.deepEqual(ficha.form.procedimientos, [])
  assert.equal(ficha.form.tratamiento, 'Procedimientos: Láser')
  const texto = guardar(ficha, { procedimientos: ['Curación'] })
  assert.equal(texto, 'Procedimientos: Curación\nProcedimientos: Láser')
  assert.equal(abrir(texto).form.tratamiento, 'Procedimientos: Láser')
})

test('quitar todas las casillas elimina la línea', () => {
  assert.equal(guardar(abrir('Procedimientos: Curación\nTexto'), { procedimientos: [] }), 'Texto')
})

test('alergias: sin aviso solo si el texto completo dice que no hay', () => {
  for (const texto of ['no', 'Ninguna', ' ninguna conocida ', 'No tiene', 'sin alergias', '', undefined]) {
    assert.equal(allergyNotice(texto), '')
  }
  for (const texto of ['Penicilina', 'no tolera la penicilina', 'Ninguna a fármacos, sí al látex']) {
    assert.equal(allergyNotice(texto), texto)
  }
})

test('alergias: vale la ficha más reciente que tenga el dato', () => {
  const ficha = (antecedentes_medicos) => ({ antecedentes_medicos })
  const fichas = [ficha('Género: Otro'), ficha('Alergias: '), ficha('Género: Otro\nAlergias: Látex'), ficha('Alergias: Yodo')]
  assert.equal(lastRecordedAllergy(fichas, null), 'Látex')
  assert.equal(lastRecordedAllergy([ficha('Alergias: ninguna'), ...fichas], null), 'ninguna')
  // historial/ sin antecedentes en cada ficha: queda la copiable.
  assert.equal(lastRecordedAllergy([{ id: 1 }], ficha('Alergias: Yodo')), 'Yodo')
  assert.equal(lastRecordedAllergy([{ id: 1 }], null), '')
})
