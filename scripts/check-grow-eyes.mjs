// Regression test for the smile, blink and independent mouth tracks in Grow.
// Run with node scripts/check-grow-eyes.mjs. Use the packed game asset.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { partGeometry } from '../content/static-sites/zannenin/grow/face.js'
import { expression, channel } from '../content/static-sites/zannenin/grow/expressions.js'

const assets = new URL('../content/static-sites/zannenin/grow/assets/', import.meta.url)
const model = JSON.parse(readFileSync(new URL('model.json', assets)))
const bytes = gunzipSync(readFileSync(new URL(model.file, assets)))
const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
const head = partGeometry(model.parts.find(p => p.name === 'head'), data)
function render(weights) {
  head.update(weights)
  return head.position.array.slice()
}

const base = render({})
const index = {}
for (const side of ['L', 'R']) {
  const blink = render({['Blink_' + side]: 1})
  index[side] = [...blink.keys()].filter(i => Math.abs(blink[i] - base[i]) > 0.05)
  assert.ok(index[side].length > 0)
}
assert.notDeepEqual(index.L, index.R)
let samples = 0
for (const smile of [0, 0.35, 0.55, 0.8, 1]) {
  for (const blink of [0, 0.22, 0.58, 1]) {
    for (const wink of [undefined, 'L', 'R']) {
      const input = {smile, blink, wink}
      const reference = expression(input)
      // A mouth animation must never take the socket away from its eyelid.
      const expected = {}
      for (const side of ['L', 'R']) {
        const eye = reference.eyes[side]
        const amount = eye.Blink + eye['Blink_' + side] + 1.25 * eye.Joy
        expected[side] = render({['Blink_' + side]: amount})
      }
      for (const lips of [{}, {U: 0.4, O: 0.6}, {Joy: 1}, {Joy: 0.35, A: 0.65}]) {
        const pose = expression({...input, lips})
        const actual = render(channel('head', pose))
        assert.equal(pose.head.Joy, lips.Joy)
        for (const side of ['L', 'R']) {
          for (const i of index[side]) {
            // The packed deltas use a step of 1/32 model unit.
            assert.ok(Math.abs(actual[i] - expected[side][i]) < 0.04,
              JSON.stringify({side, input, lips, i, actual: actual[i], expected: expected[side][i]}))
          }
        }
        samples++
      }
    }
  }
}
console.log('PASS Grow socket motion:', samples, 'poses, both eyes')
