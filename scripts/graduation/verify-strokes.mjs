/* global structuredClone */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Group, Vector3 } from 'three'
import { geometryIndex, hits, loadTS } from './stroke-geometry.mjs'
import { json, output, readProduct } from './evidence-files.mjs'

const { items, rig, dispose } = await geometryIndex()
const { bindTypewriterRig, parseTypewriterRig } = await loadTS('typewriterRig')
const parts = parseTypewriterRig(rig)
const rows = await json('src/lib/workbench/typewriterStrokes.json')
const product = await readProduct('typewriter-kimi-v1')
const groups = new Map(
  items.map((x) => {
    const node = new Group()
    node.name = x.part.node
    node.userData.partId = x.part.id
    return [node.name, node]
  }),
)
const calibrated = bindTypewriterRig(parts, groups, product)
// The unaudited path retains the pre-calibration matrix and original indices.
// Use it as a paired control on exactly the same formed geometry.
const prior = structuredClone(product)
prior.source.bundle.sha256 = '0'.repeat(64)
const original = bindTypewriterRig(parts, groups, prior)
const result = []
const chains = rows.map((r) => ({
  channel: '__strike_idx_' + r.index,
  ids: [r.key, r.lever.id, r.bar.id],
}))
for (const p of parts)
  if (p.group === 'keys' && p.index < 0)
    chains.push({ channel: '__strike_node_' + p.node, ids: [p.id] })
assert.equal(chains.length, 51)
const all = items.map((x) => groups.get(x.part.node))
function snapshot(i) {
  return [...all[i].position.toArray(), ...all[i].quaternion.toArray()]
}
function update(i) {
  items[i].set(all[i].position, all[i].quaternion)
}
const vec = new Vector3()
async function test(layout, apply, version) {
  const base = { 'explore-layout': layout }
  apply(base)
  const rest = items.map((x, i) => {
    assert.equal(x.part.id, i)
    update(i)
    return snapshot(i)
  })
  const record = {
    layout,
    version,
    channels: chains.length,
    steps: 101,
    staticPairs: 0,
    newPairs: [],
    minBarRise: Infinity,
    leverCount: 0,
  }
  const seen = new Set()
  for (const { channel, ids } of chains) {
    const active = ids.filter(
      (id) =>
        version === 'calibrated' ||
        !(items[id].part.group === 'levers' && items[id].part.index < 0),
    )
    if (active.length === 3) record.leverCount++
    const context = active.map((id) => {
      const x = items[id]
      const neighbors = items.filter(
        (y) => x !== y && x.box.clone().expandByScalar(1.7).intersectsBox(y.box),
      )
      const free = []
      for (const y of neighbors) {
        if (hits(x, y)) record.staticPairs++
        else free.push(y)
      }
      const tip = x.geometry.boundingBox.max.z
      const start = vec.set(0, 0, tip).applyMatrix4(x.matrix).y
      return { x, free, tip, start }
    })
    for (let step = 0; step <= 100; step++) {
      apply({ ...base, [channel]: step / 100 })
      active.forEach(update)
      for (const { x, free, tip, start } of context) {
        const id = x.part.id
        for (const y of free) {
          if (!x.box.intersectsBox(y.box)) continue
          const key = channel + '/' + id + '/' + y.part.id
          if (seen.has(key) || !hits(x, y)) continue
          seen.add(key)
          record.newPairs.push({ channel, from: id, to: y.part.id, first: step })
        }
        if (step === 100 && x.part.group === 'typebars') {
          const rise = vec.set(0, 0, tip).applyMatrix4(x.matrix).y - start
          record.minBarRise = Math.min(record.minBarRise, rise)
          assert.ok(rise > 0, x.part.node)
        }
      }
    }
    apply(base)
    for (const id of active) {
      update(id)
      assert.deepEqual(snapshot(id), rest[id])
    }
  }
  console.log(
    layout,
    version,
    'levers',
    record.leverCount,
    'rest',
    record.staticPairs,
    'new',
    record.newPairs.length,
    'min rise',
    record.minBarRise,
  )
  console.log(
    'new contacts by group',
    Object.fromEntries(
      Object.entries(
        Object.groupBy(
          record.newPairs,
          (p) => items[p.from].part.group + '-' + items[p.to].part.group,
        ),
      ).map(([k, a]) => [k, a.length]),
    ),
  )
  if (version === 'calibrated' && record.newPairs.length) console.log(record.newPairs.slice(0, 8))
  result.push(record)
}
try {
  for (const layout of [0, 0.6]) {
    if (!process.argv.includes('--only-calibrated')) await test(layout, original, 'prior')
    await test(layout, calibrated, 'calibrated')
  }
  const dest = output + '/typewriter'
  await mkdir(dest, { recursive: true })
  await writeFile(
    dest + (result.length === 2 ? '/strokes-only.json' : '/strokes.json'),
    JSON.stringify(result, null, 2) + '\n',
  )
  for (const row of result.filter((r) => r.version === 'calibrated')) {
    assert.equal(row.leverCount, 44)
    assert.equal(row.newPairs.length, 0, 'new contacts during independent stroke')
  }
} finally {
  dispose()
}
