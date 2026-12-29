// Intersections of distinct components and of the three moving members
// inside each wippen. Compound solids that move rigidly as one are excluded.
import assert from 'node:assert/strict'
import { writeFile, mkdir } from 'node:fs/promises'
import { MeshBVH, ExtendedTriangle } from 'three-mesh-bvh'
import { Box3, Matrix4, Vector3, Raycaster } from 'three'
import { loadPiano, archive, productFile } from './piano-geometry.mjs'
import { loadTS } from './stroke-geometry.mjs'
import { csv, sha256 } from './evidence-files.mjs'
const { adapter, show, main, table, meshes, flat, p, parts, notes, used, rest, manifest } =
  await loadPiano()
const { chainStart, chainEnd } = await loadTS('pianoCandidate')
const { course } = await loadTS('pianoMechanism/scale')
const { hitch } = await loadTS('pianoMechanism/stringing')
const {
  wingMotion,
  keyboardMotion,
  actionMotion,
  plateMotion,
  acousticMotion,
  lidMotion,
  deskMotion,
} = await loadTS('pianoMechanism/sequence')
const at = (m) =>
  (m.geometry.boundsTree ??= new MeshBVH(m.geometry, { indirect: true, targetLeafSize: 3 }))
const rel = new Matrix4()
const report = {
  configuration: await sha256(productFile),
  manifest: manifest.files,
  meshCount: meshes.flat().length,
  parts: parts.length,
  pitches: notes.length,
  frames: 0,
  strokeFrames: 0,
  triangles: adapter.root.userData.partTriangles,
  tableHits: 0,
  unisons: 0,
  wires: 0,
  intersections: [],
  candidatePairs: 0,
  testedPairs: 0,
}
const movingParts = new Set(notes.map((n) => parts[n.slot.wippen].node))
function collisionCheck(objects) {
  const bodies = objects
    .flat()
    .map((m, i) => ({ m, i, box: new Box3(), inv: new Matrix4(), last: new Map() }))
  const near = (x, y) => {
    for (let i = 0; i < 16; i++) if (Math.abs(x.elements[i] - y.elements[i]) > 1e-12) return false
    return true
  }
  const tri = { intersectsTriangles: (a, b) => a.intersectsTriangle(b) }
  return (label) => {
    for (const x of bodies) {
      const { m } = x
      x.box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)
      x.inv.copy(m.matrixWorld).invert()
    }
    bodies.sort((x, y) => x.box.min.y - y.box.min.y)
    for (let i = 0; i < bodies.length; i++) {
      const x = bodies[i]
      for (let j = i + 1; j < bodies.length && bodies[j].box.min.y <= x.box.max.y; j++) {
        const y = bodies[j]
        if (!x.box.intersectsBox(y.box)) continue
        const a = x.i < y.i ? x : y,
          b = x.i < y.i ? y : x
        const owner = a.m.userData.pianoPart
        if (owner === b.m.userData.pianoPart && !movingParts.has(owner)) continue
        const last = a.last.get(b.i)
        rel.multiplyMatrices(a.inv, b.m.matrixWorld)
        report.candidatePairs++
        if (last && near(last, rel)) continue
        if (last) last.copy(rel)
        else a.last.set(b.i, rel.clone())
        report.testedPairs++
        if (at(a.m).bvhcast(at(b.m), rel, tri)) {
          const hit = [label, a.m.name, b.m.name]
          if (report.intersections.length < 6) console.error('intersection', hit)
          report.intersections.push(hit)
        }
      }
    }
  }
}
const scan = collisionCheck(meshes)
function verifyStroke() {
  // In single-note mode the other 87 lanes are hidden, but all transformations
  // still apply. Include those lanes and the full cabinet in the collision test.
  const phases = new Set([
    ...Array.from({ length: 41 }, (_, i) => i / 40),
    0.422,
    0.46,
    0.558,
    0.787,
    0.806,
    0.862,
  ])
  for (const n of notes) {
    adapter.select(parts[n.slot.front].node, 'linkage')
    const support = adapter.root.getObjectByName('piano-bearing-section')
    assert(support)
    const section = collisionCheck([
      ...[...Object.values(n.slot)].filter((i) => i !== undefined).map((id) => meshes[id]),
      [support],
    ])
    for (const u of [...phases].sort((x, y) => x - y)) {
      show(chainStart + (chainEnd - chainStart) * u)
      scan(n.pitch + '@' + u)
      section('section ' + n.pitch + '@' + u)
      report.strokeFrames++
    }
  }
  adapter.select()
}
function verifyTimeline() {
  // After 6.18 only the two view scales change. Check those planes separately.
  for (let i = 0; i <= 3090; i++) {
    const t = i / 500
    show(t)
    scan(t)
    report.frames++
    if (i % 500 === 0) console.log('stage', t, report.testedPairs, report.intersections.length)
  }
  for (const ids of [
    wingMotion,
    keyboardMotion,
    actionMotion,
    plateMotion,
    acousticMotion,
    lidMotion,
    deskMotion,
  ]) {
    const transforms = ids.map((i) => meshes[i][0].parent)
    for (let t = 0; t <= 6; t++) {
      show(t)
      for (const m of transforms) assert(m.matrix.equals(transforms[0].matrix))
    }
  }
}
function verifyWires() {
  show(0)
  const direction = new Vector3(0, -1, 0)
  for (const n of notes) {
    const c = course(n.i),
      x = hitch(c)
    report.unisons++
    for (let j = 0; j < c.count; j++) {
      const z = c.at(x) + (j - (c.count - 1) / 2) * c.space
      const ray = new Raycaster(new Vector3(x, 1.334, z), direction)
      assert(
        ray.intersectObject(meshes[18][0], false).some((h) => h.point.y > 1.3),
        n.pitch + ' hitch',
      )
      report.wires++
    }
  }
  assert.equal(report.wires, 230)
}

function verifyAtlas() {
  show(7)
  assert(table.visible && !main.visible)
  const bounds = new Box3().setFromObject(table, true)
  const vertex = new Vector3(),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  // Fire at the largest upward-facing triangle of each unit, with every
  // other part in the candidate list (no object-id shortcuts).
  for (const [i, group] of flat.entries()) {
    let projected = 0
    const box = new Box3()
    for (const [j, m] of group.entries()) {
      assert.equal(m.geometry, meshes[i][j].geometry)
      assert.equal(m.material, meshes[i][j].material)
      const {
        index,
        attributes: { position },
      } = m.geometry
      const get = (v, k) =>
        v.fromBufferAttribute(position, index?.getX(k) ?? k).applyMatrix4(m.matrixWorld)
      for (let q = 0; q < (index?.count ?? position.count); q += 3) {
        get(a, q)
        get(b, q + 1)
        get(c, q + 2)
        box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
        const area = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)
        if (area > projected) {
          projected = area
          vertex
            .copy(a)
            .add(b)
            .add(c)
            .multiplyScalar(1 / 3)
        }
      }
    }
    assert(Math.abs(box.min.y + 0.0034) < 1e-5, parts[i].node + ' deck')
    assert(projected > 0)
    ray.ray.origin.copy(vertex).setY(9)
    const pick = adapter.pickHotspot(ray, p.hotspots)
    assert.equal(pick?.node, parts[i].node, i + ' picked ' + pick?.node)
    report.tableHits++
  }
  report.deck = [bounds.min.toArray(), bounds.max.toArray()]
  collisionCheck(flat)('table')
  show(6.18)
  const bottom = new Box3().setFromObject(main, true).min.y
  assert(bottom >= p.stage.groundY - 1e-6)
  // At the start of the change of scale, the two meshes are still separate
  // in XZ (casters only). Test small q explicitly up to plane separation.
  for (let i = 1; i < 820; i++) {
    const t = 6.18 + i / 1000
    show(t)
    const low = bottom * main.matrix.elements[5] + main.matrix.elements[13]
    const high = bounds.max.y * table.matrix.elements[5] + table.matrix.elements[13]
    if (low > high) continue
    for (const caster of [817, 818, 820]) {
      const box = new Box3().setFromObject(meshes[caster][0].parent, true)
      const top = bounds.clone().applyMatrix4(table.matrixWorld)
      assert(!box.intersectsBox(top), 'atlas/caster ' + t)
    }
    assert(low >= p.stage.groundY - 1e-6)
  }
}
function verifyReversibility() {
  const all = [...meshes.flat(), ...flat.flat()]
  const points = new Float64Array(16 * all.length)
  function atPose(progress) {
    show(7 * progress)
    for (let k = 0; k < all.length; k++) all[k].matrixWorld.toArray(points, 16 * k)
    return points
  }
  const samples = Array.from({ length: 101 }, (_, i) => atPose(i / 100).slice())
  const compare = (i) => {
    const current = atPose(i / 100)
    const saved = samples[i]
    for (let k = 0; k < current.length; k++)
      if (current[k] !== saved[k]) assert.fail('pose drift ' + i + ' ' + k)
  }
  for (let i = 100; i >= 0; i--) compare(i)
  for (let i = 0; i < 50; i++) {
    for (const j of [11, 17, 31, 44, 59, 73, 86, 96, 100, 87, 78, 54, 36, 19, 14, 0]) compare(j)
  }
  report.samples = 101
  report.cycles = 50
}
// Use conservative triangle boxes expanded by the best distance so far.
// This also handles long, very thin rails with cuboid end faces.

function closest(a, b, limit) {
  const count = (m) => m.geometry.index?.count ?? m.geometry.attributes.position.count
  if (count(a) > count(b)) return closest(b, a, limit)
  rel.copy(b.matrixWorld).invert().multiply(a.matrixWorld)
  const g = a.geometry
  const v = new ExtendedTriangle()
  const box = new Box3(),
    search = new Box3()
  let found = Infinity
  const callbacks = {
    intersectsBounds: (bounds) => search.intersectsBox(bounds),
    intersectsTriangle: (t) => {
      const d = t.distanceToTriangle(v)
      if (d < Math.min(limit, found)) {
        found = d
        search.copy(box).expandByScalar(d)
      }
      return false
    },
  }
  const bvh = at(b)
  const read = (p, k) =>
    p.fromBufferAttribute(g.attributes.position, g.index?.getX(k) ?? k).applyMatrix4(rel)
  for (let i = 0; i < count(a); i += 3) {
    read(v.a, i)
    read(v.b, i + 1)
    read(v.c, i + 2)
    v.needsUpdate = true
    box.makeEmpty().expandByPoint(v.a).expandByPoint(v.b).expandByPoint(v.c)
    search.copy(box).expandByScalar(Math.min(found, limit))
    if (search.intersectsBox(b.geometry.boundingBox)) bvh.shapecast(callbacks)
  }
  return found
}
function distance(i, j, k, l, limit = 0.008) {
  const before = k === undefined ? meshes[i] : [meshes[i][k]]
  const after = l === undefined ? meshes[j] : [meshes[j][l]]
  let best = Infinity
  for (const a of before)
    for (const b of after) {
      if (
        !a.geometry.boundingBox
          .clone()
          .applyMatrix4(a.matrixWorld)
          .expandByScalar(limit)
          .intersectsBox(b.geometry.boundingBox.clone().applyMatrix4(b.matrixWorld))
      )
        continue
      best = Math.min(best, closest(a, b, Math.min(best, limit)))
    }
  return best
}
const fixedEdges = [
  ...[0, 37, 87, 106, 132, 142].flatMap((id) => [422, 7, 3, 67, 90].map((other) => [id, other])),
  [17, 18],
  [18, 436],
  [18, 102],
  [34, 436],
  [118, 684],
  [102, 103],
  [102, 105],
  [102, 157],
  [102, 240],
  [240, 684],
  [421, 422],
  [422, 423],
  [422, 651],
  [422, 684],
  [425, 428],
  [425, 684],
  [431, 432],
  [431, 433],
  [431, 684],
  [433, 709],
  [434, 462],
  [434, 533],
  [434, 584],
  [435, 462],
  [435, 533],
  [435, 584],
  [435, 465],
  [435, 534],
  [534, 684],
  [465, 684],
  [466, 684],
  [673, 675],
  [673, 710],
  [675, 684],
  [680, 684],
  [680, 683],
  [683, 710],
  [678, 679],
  [678, 709],
  [679, 709],
  [709, 710],
  [717, 118],
  [717, 758],
  [718, 684],
  [718, 759],
  [718, 760],
  [759, 684],
  [760, 684],
  ...[809, 811, 814].flatMap((id, i) => [
    [id, 718],
    [id, 756 + i],
  ]),
  ...[
    [719, 726, 817],
    [721, 723, 818],
    [724, 725, 820],
  ].flatMap(([leg, plate, foot]) => [
    [leg, plate],
    [leg, foot],
    [plate, 684],
  ]),
]

const statics = []
function support(i, j, k, l) {
  const gap = distance(i, j, k, l)
  statics.push({ a: i, b: j, k, l, gap })
}
function staticFits() {
  show(0)
  for (const [i, j] of fixedEdges) support(i, j)
  for (const n of notes) {
    const v = n.slot
    support(v.front, v.key)
    support(v.key, 421)
    support(v.key, 423)
    support(v.key, 651)
    support(v.key, v.check)
    support(v.key, v.wippen, 0, 0)
    support(v.wippen, 7, 0)
    support(v.wippen, v.wippen, 0, 1)
    support(v.wippen, v.wippen, 0, 2)
    support(v.wippen, v.hammer, 1)
    support(v.wippen, v.hammer, 2)
    support(v.hammer, 3)
    support(v.hammer, 90)
    support(v.strings, 17)
    support(v.strings, v.tuning)
    support(v.strings, course(n.i).bass ? 157 : 103)
    support(v.strings, 18)
    support(v.tuning, 18)
    if (v.under !== undefined) {
      support(v.under, 118)
      support(v.under, 717)
      support(v.under, v.damper)
      support(v.damper, v.strings)
      support(v.damper, 34)
    }
  }
}
function testPhases() {
  const report = []
  for (const n of notes) {
    const { slot: v } = n
    adapter.select(parts[v.key].node, 'linkage')
    for (const phase of [0.35, 0.422, 0.6, 0.787]) {
      show(chainStart + (chainEnd - chainStart) * phase)
      const check = (id, i, j, k, l) => {
        const gap = distance(i, j, k, l, 0.032)
        report.push({ note: n.i, id, phase, i, j, gap })
      }
      check('heel', v.key, v.wippen, 0, 0)
      check('knuckle', v.wippen, v.hammer, 1)
      check('lever', v.wippen, v.hammer, 2)
      check('catch', v.check, v.hammer)
      check('trip', v.wippen, 67, 1)
      check('impact', v.hammer, v.strings)
      if (v.damper !== undefined) {
        check('damper', v.damper, v.strings)
        check('stem', v.damper, v.under)
        check('keyLift', v.key, v.under)
      }
    }
  }
  adapter.select()
  show(6)
  for (const n of notes)
    if (n.slot.under !== undefined) {
      const v = n.slot
      for (const [id, i, j] of [
        ['sustain', v.under, 717],
        ['damper', v.damper, v.strings],
        ['stem', v.under, v.damper],
      ]) {
        report.push({ note: n.i, id, phase: 6, i, j, gap: distance(i, j) })
      }
    }
  return report
}
function verifyFits() {
  staticFits()
  const graph = Array.from({ length: parts.length }, () => new Set())
  for (const { a, b, gap } of statics) {
    assert(gap > 0.00005 && gap < 0.0021, 'fit ' + a + '/' + b + ' ' + gap)
    graph[a].add(b)
    graph[b].add(a)
  }
  // Check the support path from every address to the rim. These are selected
  // mating regions measured in model units, not engineering tolerances.
  const reachable = new Set([684])
  for (const id of reachable) for (const linked of graph[id]) reachable.add(linked)
  assert.equal(reachable.size, parts.length)
  assert(rest.every((i) => graph[i].size))
  const pairs = testPhases()
  const roles = {
    heel: '顶柱与底座',
    knuckle: '顶杆与滚轮',
    lever: '复奏杠杆与滚轮',
    catch: '托木与槌尾',
    trip: '顶杆与调节钮',
    impact: '弦槌与琴弦',
    damper: '制音组件与弦组',
    stem: '制音杠杆与导丝',
    keyLift: '键尾与制音杠杆',
    sustain: '制音杠杆与托架',
  }
  const phaseNames = {
    0.35: '脱进',
    0.422: '击弦',
    0.6: '托木承接',
    0.787: '复奏杠杆托起',
    6: '踏板延音',
  }
  for (const row of pairs) {
    const { gap: g, phase: t, id } = row
    const inRange = (lo, hi) => assert(g > lo && g < hi, JSON.stringify(row))
    inRange(0.00005, 0.03)
    if (id === 'heel' || id === 'stem' || id === 'sustain' || id === 'keyLift') inRange(0, 0.001)
    if (id === 'damper') inRange(0.003, 0.007)
    if (id === 'impact') {
      if (t === 0.422) inRange(0.0001, 0.0003)
      else inRange(0.003, 0.02)
    }
    if (id === 'trip' && t === 0.35) inRange(0, 0.0007)
    if (id === 'knuckle') {
      if (t === 0.35) inRange(0, 0.0006)
      else inRange(0.0015, 0.008)
    }
    if (id === 'lever') {
      if (t === 0.422) inRange(0.002, 0.004)
      else inRange(0, 0.0006)
    }
    if (id === 'catch') {
      if (t === 0.6) inRange(0.0007, 0.001)
      else inRange(0.005, 0.015)
    }
  }
  report.connected = reachable.size
  report.staticFits = statics.length
  report.operatingFits = pairs.length
  const rows = [
    ['姿态', '音名', '核查内容', '节点甲', '名称甲', '节点乙', '名称乙', '最小距离（模型单位）'],
  ]
  function add(a, b, label, name, gap) {
    const pitch = (used.get(a) ?? used.get(b))?.note.pitch ?? ''
    rows.push([
      label,
      pitch,
      name,
      parts[a].node,
      p.hotspots[a].name,
      parts[b].node,
      p.hotspots[b].name,
      gap.toFixed(8),
    ])
  }
  for (const { a, b, k, l, gap } of statics)
    add(
      a,
      b,
      '整机',
      a === b
        ? l === 1
          ? '底座与顶杆'
          : '底座与复奏杠杆'
        : [k, l]
            .map((n) =>
              n === undefined ? '整件' : n === 1 ? '顶杆' : n === 2 ? '复奏杠杆' : '主体',
            )
            .join('与'),
      gap,
    )
  for (const { i, j, phase, id, gap } of pairs) add(i, j, phaseNames[phase], roles[id], gap)
  return rows
}
try {
  assert.equal(parts.length, 823)
  assert.equal(notes.length, 88)
  assert.equal(meshes.length, 823)
  assert.equal(flat.length, 823)
  assert.equal(used.size, 758)
  assert.equal(rest.length, 65)
  assert.equal(p.hotspots.length, 823)
  verifyWires()
  verifyAtlas()
  verifyReversibility()
  console.log('atlas picks', report.tableHits, 'samples', report.samples)
  verifyTimeline()
  verifyStroke()
  const rows = verifyFits()
  await mkdir(archive, { recursive: true })
  await writeFile(archive + '/audit.json', JSON.stringify(report, null, 2) + '\n')
  assert.equal(report.intersections.length, 0)
  await csv(archive + '/fits.csv', rows)
  console.log(report)
} finally {
  adapter.dispose()
}
