import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dropRepeats, isAlbumPage } from './vamRecords.ts'
import type { VamRecord } from './vamRecords.ts'

let next = 0
function record(title: string, maker?: string, extra: Partial<VamRecord> = {}): VamRecord {
  next++
  return {
    systemNumber: `O${next}`,
    _primaryTitle: title,
    _primaryMaker: { name: maker },
    _primaryImageId: `2006AA${next}`,
    ...extra,
  }
}

const ids = (records: VamRecord[]) => records.map((r) => r.systemNumber)

test('keeps the first two of a series and everything else, in order', () => {
  const guy = () => record('Guy Little Theatrical Photograph', 'London Stereoscopic')
  const input = [guy(), record('Gracie Fields', 'Bassano'), guy(), guy(), record('Kettle'), guy()]
  assert.deepEqual(ids(dropRepeats(input, 'photograph')), ids([0, 1, 2, 4].map((i) => input[i])))
})

test('the same title by different makers is not a series', () => {
  const input = ['Constable', 'Turner', 'Crome', 'Read'].map((m) => record('Landscape', m))
  assert.equal(dropRepeats(input).length, 4)
})

test('untitled pieces are not a series', () => {
  const input = Array.from({ length: 5 }, () => record('', 'Unknown'))
  assert.equal(dropRepeats(input).length, 5)
  const generic = () => record('Sculpture', 'Unknown', { objectType: 'sculpture' })
  assert.equal(dropRepeats([generic(), generic(), generic()]).length, 3)
})

test('a series searched for by name is shown in full', () => {
  const input = Array.from({ length: 5 }, () => record('Guy Little Theatrical Photograph', 'LSC'))
  assert.equal(dropRepeats(input, 'Guy  Little ').length, 5)
  assert.equal(dropRepeats(input, 'theatrical').length, 2)
})

test('one image is shown once, however many records use it', () => {
  const input = [
    record('Design for textile', 'Vanessa Bell', { _primaryImageId: '2024NT2957' }),
    record('Design for a rug', 'Vanessa Bell', { _primaryImageId: '2024NT2957' }),
  ]
  assert.deepEqual(ids(dropRepeats(input)), ids([input[0]]))
})

test('spots album pages without catching proper photographs', () => {
  const miniature = (accessionNumber: string, _primaryImageId: string) =>
    isAlbumPage(record('', '', { accessionNumber, _primaryImageId }))
  // Each checked by eye.
  for (const [accession, image] of [
    ['P.92-1922', '2017JY2048'],
    ['P.53-1923', '2017JU2139'],
    ['P.81-1928', '2017KA5834'],
    ['P.65-1927', '2017KB3414'],
    ['P.34-1930', '2019LX1847'],
    ['P.2-1937', '2017JV2822'],
  ])
    assert.equal(miniature(accession, image), true, image)
  for (const [accession, image] of [
    ['P.75-1928', '2019MD6132'],
    ['P.35-1937', '2016JA2701'],
    ['P.1-1917', '2024NT9475'],
    ['P.139-1929', '2006AF8923'],
    ['P.8-1947', '2018LC7393'],
    ['IS.13:259/1-1962', '2017KL7275'],
    ['8643B', '2017KK0115'],
  ])
    assert.equal(miniature(accession, image), false, image)
})
