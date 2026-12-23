import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import type { Artwork } from '../types/artwork.ts'
import { keepOrder, streamWallPage } from './streamWallPage.ts'

function works(museum: string, count: number): Artwork[] {
  return Array.from({ length: count }, (_, i) => ({ uid: `${museum}${i}` }) as Artwork)
}

const uids = (artworks: Artwork[]) => artworks.map((artwork) => artwork.uid)

function setUp(t: TestContext, museums: number) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const settle: { resolve: (artworks: Artwork[]) => void; reject: (err: Error) => void }[] = []
  const searches = Array.from(
    { length: museums },
    () => new Promise<Artwork[]>((resolve, reject) => settle.push({ resolve, reject })),
  )
  const controller = new AbortController()
  const reports: string[][] = []
  const page = streamWallPage(searches, {
    signal: controller.signal,
    onProgress: (artworks) => reports.push(uids(artworks)),
  })
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve))
  return {
    page,
    reports,
    abort: () => controller.abort(),
    answer: async (i: number, artworks: Artwork[]) => {
      settle[i].resolve(artworks)
      await flush()
    },
    fail: async (i: number) => {
      settle[i].reject(new Error('down'))
      await flush()
    },
    wait: (ms: number) => t.mock.timers.tick(ms),
  }
}

test('shows museums that have answered without waiting for one that has not', async (t) => {
  const s = setUp(t, 3)
  await s.answer(0, works('a', 2))
  await s.answer(1, works('b', 2))
  s.wait(150)
  assert.deepEqual(s.reports, [['a0', 'b0', 'a1', 'b1']])
  await s.fail(2)
  assert.deepEqual(uids(await s.page), ['a0', 'b0', 'a1', 'b1'])
})

test('holds back the bulk of a fast museum until the others have had a moment', async (t) => {
  const s = setUp(t, 2)
  await s.answer(0, works('a', 24))
  s.wait(150)
  assert.equal(s.reports.at(-1)?.length, 8)
  s.wait(1000)
  assert.equal(s.reports.at(-1)?.length, 24)
  await s.answer(1, [])
  assert.equal((await s.page).length, 24)
})

test('only ever appends, and places everything exactly once', async (t) => {
  const s = setUp(t, 4)
  await s.answer(2, works('c', 24))
  s.wait(150)
  await s.answer(0, works('a', 3))
  s.wait(400)
  await s.answer(3, works('d', 24))
  s.wait(2000)
  await s.answer(1, works('b', 11))
  const final = uids(await s.page)
  assert.ok(s.reports.length >= 3)
  for (const report of s.reports) assert.deepEqual(report, final.slice(0, report.length))
  assert.equal(final.length, 62)
  assert.equal(new Set(final).size, 62)
})

test('goes quiet once cancelled', async (t) => {
  const s = setUp(t, 2)
  await s.answer(0, works('a', 24))
  s.abort()
  s.wait(5000)
  await s.answer(1, works('b', 24))
  s.wait(5000)
  assert.deepEqual(s.reports, [])
})

test('has nothing to show when no museum finds anything', async (t) => {
  const s = setUp(t, 2)
  await s.answer(0, [])
  await s.fail(1)
  assert.deepEqual(await s.page, [])
  assert.deepEqual(s.reports, [])
})

test('keepOrder leaves shown pieces in place, drops missing ones, adds new ones last', () => {
  const [a, b, c, d] = works('x', 4)
  assert.deepEqual(uids(keepOrder([d, c, a], [a, b, c])), uids([a, c, d]))
})
