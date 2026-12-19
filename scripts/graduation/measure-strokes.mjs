import { format, resolveConfig } from 'prettier'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Vector3, Quaternion, Matrix4 } from 'three'
import { json, output } from './evidence-files.mjs'
import { geometryIndex, hits, loadTS } from './stroke-geometry.mjs'

// Three character slots in the extracted binding point to small hardware.
// Use the lever in the next matching column of the original 44-slot layout.
const replacements = new Map([
  [0, 159],
  [5, 164],
  [40, 199],
])
const photo = (await json('artifacts/kimi-imports/typewriter/assets/photo-geometry.json')).items
const { items, dispose } = await geometryIndex()
const round = (n) => +n.toFixed(8)
const pos = new Vector3(),
  q = new Quaternion(),
  delta = new Quaternion(),
  off = new Vector3()
const xAxis = new Vector3(1, 0, 0)

function leverAnchor(x) {
  const s = photo.find((s) => x.part.name.endsWith(s.id))
  assert.ok(s)
  const holes = s.holes
    .map((points) => {
      const center = points
        .reduce((sum, [x, z]) => sum.add(new Vector3(x, 0, z)), new Vector3())
        .multiplyScalar(1 / points.length)
      return center
    })
    .sort((a, b) => a.lengthSq() - b.lengthSq())
  const pivot = holes[0] ?? new Vector3()
  pivot.y = x.geometry.boundingBox.getCenter(new Vector3()).y
  return { pivot, origin: holes.length ? 'outline-hole' : 'midplane' }
}
function barAnchor(x) {
  // The short brass cylinder is normal to the blade. Rotating about that
  // cylinder would yaw the slug. Use the top of the corresponding segment
  // guide as a transverse reference (one narrow slot per typebar).
  const segment = items.find((a) => a.part.node === 'part-094')
  const slot = segment.node
    .listChildren()
    .find((n) => n.getName() === 'part-094-surface-' + (x.part.index + 2))
  assert.ok(slot)
  const top = slot.getMesh().listPrimitives()[0].getAttribute('POSITION').getMax([])[1]
  const pivot = new Vector3(0, top, 0)
    .applyMatrix4(new Matrix4().fromArray(slot.getMatrix()))
    .applyMatrix4(segment.matrix)
    .applyMatrix4(x.inverse)
  assert.ok(pivot.length() < 0.1 && pivot.z < 0)
  return { pivot, origin: 'segment-guide' }
}
const references = new Map()
function calibrate(x, isBar, layered = false) {
  if (!layered) references.set(x, isBar ? barAnchor(x) : leverAnchor(x))
  const { pivot, origin } = references.get(x)
  pivot.fromArray(pivot.toArray().map(round))
  // The bar's own X follows the fan. All levers have a common transverse
  // reference in their rest pose, including oblique stamped rods.
  const axis = isBar ? xAxis : xAxis.clone().applyQuaternion(x.restQ.clone().invert()).normalize()
  const max = isBar ? (layered ? -0.35 : -0.16) : 0.08
  const near = items.filter(
    (y) => x !== y && x.box.clone().expandByScalar(1.1).intersectsBox(y.box),
  )
  const rest = near.filter((y) => hits(x, y))
  const candidates = near.filter((y) => !rest.includes(y))
  const move = (angle) => {
    q.copy(x.restQ).multiply(delta.setFromAxisAngle(axis, angle))
    pos
      .copy(x.restP)
      .add(off.copy(pivot).applyQuaternion(x.restQ))
      .sub(off.copy(pivot).applyQuaternion(q))
    x.set(pos, q)
  }
  let safe = max,
    obstacle = null
  for (let i = 1; i <= 100; i++) {
    move((max * i) / 100)
    const blocked = candidates.find((y) => hits(x, y))
    if (!blocked) continue
    obstacle = blocked.part.id
    let lo = (i - 1) / 100,
      hi = i / 100
    for (let j = 0; j < 10; j++) {
      const mid = (lo + hi) / 2
      move(max * mid)
      if (candidates.some((y) => hits(x, y))) hi = mid
      else lo = mid
    }
    safe = max * lo * 0.87
    break
  }
  x.set()
  return { id: x.part.id, pivot: pivot.toArray(), origin, radians: round(safe), obstacle }
}

try {
  const records = []
  for (let i = 0; i < 44; i++) {
    const byGroup = (g) => items.find((x) => x.part.group === g && x.part.index === i)
    const key = byGroup('keys'),
      bar = byGroup('typebars'),
      lever = byGroup('levers') ?? items.find((x) => x.part.id === replacements.get(i))
    assert.equal(lever.part.group, 'levers')
    assert.equal(key.part.name.split(' · ').at(-1), bar.part.name.split(' · ').at(-1))
    if (replacements.has(i)) {
      assert.equal(lever.part.index, -1)
      const slot = items.find((x) => x.part.group === 'hardware' && x.part.index === i)
      assert.ok(
        Math.abs(slot.restP.x - lever.restP.x) < 0.07 &&
          Math.abs(slot.restP.z - lever.restP.z) < 0.001,
      )
    }
    const row = {
      index: i,
      key: key.part.id,
      bar: calibrate(bar, true),
      lever: calibrate(lever, false),
    }
    console.log(
      i,
      row.key,
      row.bar.radians,
      row.lever.radians,
      row.bar.obstacle,
      row.lever.obstacle,
    )
    records.push(row)
  }
  const { computeTypewriterDisassemblyLayout } = await loadTS('typewriterDisassemblyLayout')
  const plans = computeTypewriterDisassemblyLayout(items.map((x) => x.part))
  for (const [i, item] of items.entries()) {
    item.restP.copy(plans[i].exploded)
    item.restQ.copy(plans[i].explodedQuaternion)
    item.set()
  }
  for (const row of records) {
    for (const group of ['bar', 'lever']) {
      const model = row[group]
      const x = items.find((x) => x.part.id === model.id)
      const result = calibrate(x, group === 'bar', true)
      model.layered = result.radians
      model.layerObstacle = result.obstacle
      if (result.obstacle) console.log('layer limit', x.part.id, model.layered, result.obstacle)
    }
  }
  const dst = output + '/typewriter'
  await mkdir(dst, { recursive: true })
  await writeFile(dst + '/measured-strokes.json', JSON.stringify(records, null, 2) + '\n')
  const runtime = 'src/lib/workbench/typewriterStrokes.json'
  const binding = ({ id, pivot, radians, layered }) => ({ id, pivot, radians, layered })
  const result = records.map(({ index, key, bar, lever }) => ({
    index,
    key,
    bar: binding(bar),
    lever: binding(lever),
  }))
  for (const row of result) {
    assert.ok(
      row.bar.radians < 0 && row.bar.layered < 0 && row.lever.radians > 0 && row.lever.layered > 0,
    )
  }
  if (process.argv.includes('--write')) {
    await writeFile(
      runtime,
      await format(JSON.stringify(result), { ...(await resolveConfig(runtime)), parser: 'json' }),
    )
  } else assert.deepEqual(await json(runtime), result)
} finally {
  dispose()
}
