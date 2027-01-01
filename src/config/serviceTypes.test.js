import assert from 'node:assert/strict'
import { test } from 'node:test'
import { servicesData, specialtiesData } from '../data/services.js'
import { DIAGNOSIS_SERVICE } from './diagnosis.js'
import { toServiceType } from './serviceTypes.js'

const LEGACY = [
  ['Onicocriptosis Grave', 'Onicocríptosis Grave'],
  ['Onicocriptosis Grave (Infección)', 'Onicocríptosis Grave (Infección)'],
  ['Reconstrucción Ungueal', 'Reconstrucción Ungeal'],
]

const titles = [...servicesData, ...specialtiesData].map((service) => service.title)

for (const [title, serviceType] of LEGACY) {
  test(`"${title}" se muestra corregido y se envía como "${serviceType}"`, () => {
    assert.ok(titles.includes(title), 'el título corregido debe existir en services.js')
    assert.equal(toServiceType(title), serviceType)
  })
}

test('los demás servicios se envían con su mismo título', () => {
  const corrected = LEGACY.map(([title]) => title)
  const others = [DIAGNOSIS_SERVICE, ...titles.filter((title) => !corrected.includes(title))]
  for (const title of others) assert.equal(toServiceType(title), title)
})
