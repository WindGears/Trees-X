import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Matrix4, Vector3 } from 'three'
import { loadAssembly, colliders } from './action-geometry.mjs'
import { loadTS, hits } from './stroke-geometry.mjs'
import { readProduct } from './evidence-files.mjs'

const dir = 'artifacts/graduation/mechanics/front-strike'
const version = process.argv[2] ?? 'v1'
assert.ok(['v1', 'v2', 'paint-study'].includes(version))
const { nodes, parts, dispose } = await loadAssembly(version)
const { assembleTypewriter } = await loadTS('typewriterMechanism/index')
const { printPoint, radius } = await loadTS('typewriterMechanism/action')
const p = await readProduct('typewriter-kimi-v1')
const { typewriterTable: table } = await loadTS('studio/typewriterTable')
const { apply, references, chains, edition, dispose: restore } = assembleTypewriter(parts, nodes, p)
const index = colliders(nodes)
const { items } = index
const scale = p.source.transform.scale
const limits = { clearance: Infinity, edge: Infinity, landed: 0 }
const arms = new Set(chains.map((c) => c.lever))
function tabletop(flat) {
  const point = new Vector3()
  for (const a of items) {
    const { min, max } = a.box
    let gap = scale * min.y - p.stage.groundY
    let edge = Math.min(
      table.width / 2 - scale * Math.max(Math.abs(min.x), Math.abs(max.x)),
      table.depth / 2 - scale * Math.max(Math.abs(min.z), Math.abs(max.z)),
    )
    if (flat || gap < 0.001 || edge < table.radius) {
      const xyz = a.geometry.getAttribute('position')
      gap = Infinity
      edge = Infinity
      for (let i = 0; i < xyz.count; i++) {
        point.fromBufferAttribute(xyz, i).applyMatrix4(a.matrix).multiplyScalar(scale)
        gap = Math.min(gap, point.y - p.stage.groundY)
        edge = Math.min(
          edge,
          table.width / 2 - Math.abs(point.x),
          table.depth / 2 - Math.abs(point.z),
        )
      }
      if (flat) {
        const plane = references.has(a.node.name) ? 0.079 : arms.has(a.node) ? 0.496 : 0.058
        assert.ok(Math.abs(gap + p.stage.groundY - scale * plane) < 1e-6, a.id + ' height ' + gap)
        limits.landed++
      }
    }
    assert.ok(
      gap >= 0.0008 && edge > table.radius,
      'table ' + a.id + ' gap ' + gap + ' edge ' + edge + ' at ' + sample,
    )
    limits.clearance = Math.min(limits.clearance, gap)
    limits.edge = Math.min(limits.edge, edge)
  }
}
const counts = {
  static: 0,
  layout: 0,
  strike: 0,
  simultaneous: 0,
  feed: 0,
  ribbon: 0,
  return: 0,
  transition: 0,
}
const detected = new Map()
let comparisonCount = 0,
  checked = 0,
  status = 'static',
  sample = 0
const max = { lengthError: 0, dipError: 0, pointError: 0 }
const hitsAt = new Set(),
  key = (a, b) => a.id * items.length + b.id
const before = new Matrix4(),
  previous = new Map()
function check(a, b, cache) {
  if (a === b || !a.box.intersectsBox(b.box)) return
  if (cache && !a.flexible.length && !b.flexible.length) {
    // Only reuse a negative result for an unchanged relative transform.
    const id = key(a, b)
    before.multiplyMatrices(a.inverse, b.matrix)
    const last = previous.get(id)
    if (last && last.elements.every((x, i) => Math.abs(x - before.elements[i]) < 1e-12)) return
    previous.set(id, before.clone())
  }
  comparisonCount++
  if (hits(a, b)) {
    const pair = [a.id, b.id].sort((x, y) => x - y).join('/')
    if (!detected.has(status + ' ' + pair)) detected.set(status + ' ' + pair, sample)
    hitsAt.add(status + ' ' + sample + ' ' + pair)
  }
}
function scan(active) {
  counts[status]++
  index.update(active)
  if (active) {
    for (const a of active) for (const b of items) check(a, b, false)
  } else {
    const work = items.slice().sort((a, b) => a.box.min.y - b.box.min.y)
    for (let i = 0; i < work.length; i++) {
      const a = work[i]
      for (let j = i + 1; j < work.length && work[j].box.min.y <= a.box.max.y; j++)
        check(a, work[j], true)
    }
  }
}
const strokeItems = (c) => [c.cap, c.bar, c.lever, c.link].map((n) => items[n.userData.partId])
const ink = [items[112], items[113]]
function layout(t) {
  return { 'explore-layout': t }
}
function contacts() {
  console.log(status, counts[status], detected.size, Array.from(detected).slice(0, 4))
}
try {
  assert.equal(items.length, 572)
  assert.equal(chains.length, 44)
  assert.equal(new Set(chains.map((c) => c.link)).size, 44)
  apply({})
  scan()
  contacts()
  const fast = process.argv.includes('--quick')
  const points = fast ? 100 : 1000
  const poses = []
  status = 'layout'
  for (let j = 0; j <= points; j++) {
    sample = j / points
    apply(layout(sample))
    scan()
    tabletop(j === points)
    if (j % (points / 100) === 0)
      poses.push(Float64Array.from(items.flatMap((a) => a.matrix.elements)))
  }
  for (let j = 100; j >= 0; j--) {
    apply(layout(j / 100))
    index.update()
    for (let i = 0; i < items.length; i++)
      for (let k = 0; k < 16; k++)
        assert.equal(items[i].matrix.elements[k], poses[j][i * 16 + k], 'backward ' + j + ' / ' + i)
  }
  contacts()
  status = 'strike'
  const tmp = new Vector3(),
    steps = fast ? 10 : 100
  for (const t of [0, 0.6]) {
    const base = layout(t)
    apply(base)
    index.update()
    for (const c of chains) {
      const active = [...strokeItems(c), ...ink]
      const initial = c.cap.position.y
      for (let j = 1; j <= steps; j++) {
        const f = j / steps
        sample = [c.index, t, f].join(':')
        apply({ ...base, [c.channel]: f })
        scan(active)
        const length = tmp
          .copy(c.heel)
          .applyQuaternion(c.bar.quaternion)
          .add(c.bar.position)
          .distanceTo(c.link.position)
        max.lengthError = Math.max(max.lengthError, Math.abs(c.length - length))
        if (j === steps) {
          max.dipError = Math.max(max.dipError, Math.abs(initial - c.cap.position.y - 0.18))
          tmp.set(0, 0.154, radius).applyQuaternion(c.bar.quaternion).add(c.bar.position)
          tmp.y -= t === 0 ? 0 : 1.37
          max.pointError = Math.max(max.pointError, tmp.distanceTo(printPoint))
          assert.ok(items[112].box.max.y > printPoint.y + (t === 0 ? 0 : 1.37))
          checked++
        }
      }
      apply(base)
      index.update(active)
    }
    for (const p of parts.filter((x) => x.group === 'keys' && x.index < 0)) {
      const group = [items[p.id], items[511], items[512]]
      for (let j = 1; j <= steps; j++) {
        sample = [p.id, t, j].join(':')
        apply({ ...base, ['__strike_node_' + p.node]: j / steps })
        scan(group)
      }
      apply(base)
      index.update(group)
    }
  }
  contacts()
  status = 'simultaneous'
  apply({})
  index.update()
  for (let i = 0; i < chains.length; i++) {
    for (let j = i + 1; j < chains.length; j += fast ? 9 : 1) {
      const a = chains[i],
        b = chains[j]
      const active = [...strokeItems(a), ...strokeItems(b), ...ink]
      sample = i + ':' + j
      apply({ [a.channel]: 1, [b.channel]: 1 })
      scan(active)
      apply({})
      index.update(active)
    }
  }
  contacts()
  status = 'feed'
  const carriage = [
    items[95],
    ...items.slice(103, 110),
    ...items.slice(499, 501),
    ...[502, 503, 505, 506, 507, 508, 509].map((i) => items[i]),
  ]
  for (let j = 0; j <= steps; j++) {
    sample = j / steps
    apply({ __strike_columns: 10 * sample })
    scan(carriage)
    apply({ __strike_columns: 10 * sample, __strike_return: 1, __strike_teeth: 10 })
    scan(carriage)
  }
  contacts()
  status = 'ribbon'
  apply({})
  index.update()
  for (let i = 0; i <= steps * 4; i++) {
    sample = i / (steps * 4)
    apply({ __strike_ribbon: (sample * 2 * Math.PI * 0.65) / 0.054 })
    scan([items[110], items[111]])
  }
  apply({})
  index.update()
  status = 'return'
  // Roll through a whole revolution at several carriage positions. The
  // carriage lever sweeps back while the platen continues feeding paper.
  for (const u of [0, 5, 10])
    for (let j = 0; j <= steps * 3; j++) {
      const t = j / (steps * 3)
      sample = [u, t].join(':')
      apply({
        __strike_columns: u,
        __strike_return: 1 - t,
        __strike_lines: t * 18,
        __strike_teeth: 14,
      })
      scan(carriage)
    }
  contacts()
  status = 'transition'
  for (let j = 0; j <= (fast ? 30 : 300); j++) {
    const t = (j / (fast ? 30 : 300)) * 0.62
    sample = t
    apply({
      ...layout(t),
      'press-key': 1,
      __strike_columns: 10,
      __strike_lines: 9,
      __strike_teeth: 13,
      __strike_ribbon: 10,
      __strike_return: 1,
    })
    scan()
  }
  contacts()
  const rounds = 50
  for (let j = 0; j < rounds; j++) {
    apply(layout(1))
    index.update()
    for (const a of items)
      for (let k = 0; k < 16; k++) assert.equal(a.matrix.elements[k], poses[100][a.id * 16 + k])
    apply({})
    index.update()
    for (const a of items)
      for (let k = 0; k < 16; k++) assert.equal(a.matrix.elements[k], poses[0][a.id * 16 + k])
  }
  await mkdir(dir, { recursive: true })
  const report = {
    version,
    edition,
    fast,
    rounds,
    limits,
    counts,
    checked,
    max,
    comparisonCount,
    contacts: hitsAt.size,
    pairs: [...detected],
  }
  await writeFile(
    dir + '/' + version + (fast ? '-quick' : '') + '.json',
    JSON.stringify(report, null, 2) + '\n',
  )
  console.log('rigid links, key dip & common point', checked, max, 'intersections', hitsAt.size)
  assert.equal(checked, 88)
  assert.ok(Object.values(max).every((v) => v < 1e-8))
  assert.equal(hitsAt.size, 0)
} finally {
  index.dispose()
  restore()
  dispose()
}
