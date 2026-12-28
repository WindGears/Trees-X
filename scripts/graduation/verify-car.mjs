// Run from the project root. Requires the licensed local car, no database.
import assert from 'node:assert/strict'
import { writeFile, mkdir } from 'node:fs/promises'
import { Matrix4, Box3, Vector3, Line3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { csv } from './evidence-files.mjs'
import { fittedCar, colliders, partKey } from './car-geometry.mjs'
import { carCopy } from './reventon-notes.mjs'

const variant = process.argv[2] ?? 'v2'
const car = await fittedCar(variant)
const { pres, byKey, assemblyLayers, assemblyWindow, info } = car
const { items, pose, dispose } = colliders(car)
const output = 'artifacts/graduation/mechanics/car-' + variant
await mkdir(output, { recursive: true })
const fixed = new Set([
  'body',
  'cockpit_console',
  'engine_shroud_left',
  'engine_shroud_right',
  'v12_block',
  'v12_plumbing',
])
const same = (a, b) => a.elements.every((n, i) => Math.abs(n - b.elements[i]) < 1e-9)
const identity = new Matrix4()
const fmt = (v) =>
  v
    .toArray()
    .map((x) => +x.toFixed(5))
    .join(' ')
const metrics = (box) => [fmt(box.getCenter(new Vector3())), fmt(box.getSize(new Vector3()))]

async function inventory() {
  const sources = new Map(items.map((it) => [it.label, it]))
  const assigned = new Set()
  const initial = new Map(items.map((it) => [it.label, it.box.clone()]))
  const rows = [
    [
      '层级',
      '入口',
      '名称',
      '绑定节点',
      '子层',
      '子层名',
      '资料',
      '证据范围',
      '展示动作',
      '说明',
      '装配中心 xyz',
      '装配尺寸 xyz',
      '展开中心 xyz',
      '展开尺寸 xyz',
      '网格',
      '三角面',
      '运行网格名',
    ],
  ]
  pose(1)
  for (const it of items) {
    assert.equal(same(it.matrix, identity), fixed.has(it.label), it.label)
    assert.ok(Number.isFinite(it.box.min.y) && Number.isFinite(it.box.max.y))
  }
  let layered = 0
  for (const h of pres.hotspots) {
    const key = partKey(h.node)
    const layers = assemblyLayers(h.node)
    const copy = carCopy(h)
    assert.equal(h.name, copy.name)
    assert.equal(h.description, copy.description)
    if (layers.length) layered++
    const keys = layers.length ? layers.map((l) => key + '/' + l.id) : [key]
    for (const name of keys) {
      assert.ok(sources.has(name) && !assigned.has(name), name)
      assigned.add(name)
    }
    function row(labels, layer) {
      const rest = new Box3(),
        final = new Box3()
      const meshes = []
      for (const label of labels) {
        const it = sources.get(label)
        rest.union(initial.get(label))
        // Use actual transformed vertices rather than a rotated AABB.
        const pos = it.geometry.getAttribute('position'),
          v = new Vector3()
        for (let i = 0; i < pos.count; i++)
          final.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(it.matrix))
        meshes.push(...it.meshes)
      }
      const n = meshes.reduce((sum, m) => sum + m.geometry.index.count / 3, 0)
      assert.ok(n > 0)
      const window = assemblyWindow(h.node)
      const action = fixed.has(key)
        ? '保留安装位置'
        : window
          ? '结构展示，局部分层区间 ' + window.join(' 至 ')
          : '结构展示'
      if (layer) assert.ok(layer.description && layer.name)
      rows.push([
        layer ? '子层' : '入口',
        h.id,
        h.name,
        h.node,
        layer?.id,
        layer?.name,
        copy.refs,
        copy.certainty,
        action,
        layer?.description ?? copy.description,
        ...metrics(rest),
        ...metrics(final),
        meshes.length,
        n,
        meshes.map((m) => m.name).join(' / '),
      ])
    }
    row(keys)
    for (const [i, l] of layers.entries()) row([keys[i]], l)
  }
  assert.equal(assigned.size, items.length)
  assert.equal(items.length, 101)
  assert.equal(owners.size, 365)
  assert.equal(layered, 16)
  assert.equal(pres.hotspots.length, 40)
  assert.equal(rows.length, 118)
  assert.equal(
    items.reduce((n, it) => n + it.geometry.attributes.position.count / 3, 0),
    info.fittedTriangles,
  )
  await csv(output + '/components.csv', rows)
  pose(0)
  return {
    entries: pres.hotspots.length,
    layered,
    sublayers: rows.length - 1 - pres.hotspots.length,
    groups: items.length,
    meshes: Array.from(byKey.values()).flat().length,
  }
}

// These components share one transform. Check the otherwise invisible
// interference between the two springs and the upper wishbone separately.
function checkDampers() {
  const gaps = []
  for (const side of ['left', 'right']) {
    const group = byKey.get('suspension_rear_' + side)
    const arm = group.find((m) => m.name.startsWith('fixed__17948__'))
    const tree = new MeshBVH(arm.geometry, { indirect: true })
    for (const target of ['springs', 'dampers']) {
      const other = group.find((m) => m.name.endsWith('__' + target))
      const relative = arm.matrixWorld.clone().invert().multiply(other.matrixWorld)
      assert.ok(!tree.intersectsGeometry(other.geometry, relative), side + ' ' + target)
      const { distance } = tree.closestPointToGeometry(other.geometry, relative)
      assert.ok(distance > 0.0004)
      gaps.push({ side, target, distance })
    }
  }
  return gaps
}

// The rear pipework is a single selectable component. Cross-check its two
// internal interfaces on both banks and test the silencer against the body
// even if an unrelated pre-existing contact existed on the same component.
function checkPipes() {
  const group = byKey.get('v12_plumbing')
  const silencer = group.find((m) => m.name === 'fitted__rear__silencer')
  const tree = new MeshBVH(silencer.geometry, { indirect: true })
  const body = items.find((i) => i.label === 'body')
  assert.ok(!body.tree.intersectsGeometry(silencer.geometry, silencer.matrixWorld))
  const interfaces = []
  for (const key of ['fixed__17948__v12_plumbing', 'fixed__15023__v12_plumbing__outlet']) {
    const other = group.find((m) => m.name === key)
    const relative = silencer.matrixWorld.clone().invert().multiply(other.matrixWorld)
    const segment = new Line3()
    const contact = new Box3()
    tree.bvhcast(new MeshBVH(other.geometry, { indirect: true }), relative, {
      intersectsTriangles(a, b) {
        if (a.intersectsTriangle(b, segment, true)) {
          contact.expandByPoint(segment.start.applyMatrix4(silencer.matrixWorld))
          contact.expandByPoint(segment.end.applyMatrix4(silencer.matrixWorld))
        }
        return false
      },
    })
    assert.ok(contact.min.x < -0.04 && contact.max.x > 0.04, key)
    interfaces.push({ key, left: contact.min.x, right: contact.max.x })
  }
  return interfaces
}

// A door can still touch the rubber strip while catching the painted sill.
// Resolve each hit back to its two runtime meshes, including a pair that
// appears for the first time while its parent groups are already touching.
const owners = new Map()
for (const item of items) {
  let end = 0
  item.sources = item.meshes.map((mesh) => {
    end += mesh.geometry.index.count / 3
    return { end, name: mesh.name }
  })
  assert.equal(end, item.geometry.getAttribute('position').count / 3)
  for (const source of item.sources) {
    assert.ok(!owners.has(source.name), source.name)
    owners.set(source.name, item.label)
  }
}
function sourceName(item, id) {
  const f = item.tree.resolveTriangleIndex(id)
  return item.sources.find((row) => f < row.end).name
}
let detailedQueries = 0
function meshHits(a, b, matrix) {
  const hits = new Set()
  detailedQueries++
  a.tree.bvhcast(b.tree, matrix, {
    intersectsTriangles(u, v, i, j) {
      if (!u.intersectsTriangle(v)) return false
      const x = sourceName(a, i),
        y = sourceName(b, j)
      hits.add(x + '|' + y)
      return false
    },
  })
  return [...hits]
}
const meshRows = [
  ['路径', '单元 A', '网格 A', '单元 B', '网格 B', '区间首样本', '区间末样本', '步数', '事件'],
]
const meshAnomalies = []
function record(map, key, i) {
  if (!map.has(key)) map.set(key, [])
  const spans = map.get(key),
    last = spans.at(-1)
  if (!last || last[1] !== i - 1) spans.push([i, i])
  else last[1] = i
}

// Sorted broad phase and exact triangle queries on the fitted meshes. Cache
// only pairs whose *relative transform* is unchanged between samples.
const memo = new Map()
const relative = new Matrix4()
let queries = 0,
  minY = Infinity
const door = (a) => a.label.startsWith('Door_')
function hits(p, d, doorsOnly) {
  pose(p, d)
  const keys = [],
    meshes = []
  const sorted = items.slice().sort((a, b) => a.box.min.z - b.box.min.z)
  for (const [i, x] of sorted.entries()) {
    minY = Math.min(minY, x.box.min.y)
    for (let j = i + 1; j < sorted.length && sorted[j].box.min.z <= x.box.max.z; j++) {
      const y = sorted[j]
      if (doorsOnly && !door(x) && !door(y)) continue
      if (!x.box.intersectsBox(y.box)) continue
      const a = x.i < y.i ? x : y,
        b = x.i < y.i ? y : x
      const id = a.i * items.length + b.i
      relative.multiplyMatrices(a.inverse, b.matrix)
      let old = memo.get(id)
      if (!old || !same(old.matrix, relative)) {
        old = { matrix: relative.clone(), hit: a.tree.intersectsGeometry(b.geometry, relative) }
        old.pairs = old.hit ? meshHits(a, b, relative) : []
        if (old.hit) assert.ok(old.pairs.length, a.label + ' / ' + b.label)
        memo.set(id, old)
        queries++
      }
      if (old.hit) {
        keys.push([a.label, b.label].sort().join('|'))
        meshes.push(...old.pairs)
      }
    }
  }
  return { keys, meshes }
}
const initial = hits(0, 0, false)
assert.ok(
  !initial.keys.some((k) => k.split('|').includes('front_bay')),
  'Tub touches the closed hood or body',
)
assert.ok(!initial.keys.some((k) => k.includes('Wheel_')), 'Wheel layer contact before motion')
const rest = new Set(initial.keys)
const meshRest = new Set(initial.meshes)
const anomalies = []
const contactRows = [
  ['路径', '对象 A', '对象 B', '起点', '终点', '区间首样本', '区间末样本', '步数', '分类'],
]
const stable = (key) => key.split('|').every((k) => fixed.has(k))
function line(name, n, coords, sample = (p, d) => hits(p, d, false)) {
  const seen = new Map(),
    detail = new Map()
  for (let i = 0; i <= n; i++) {
    const [p, d] = coords(i / n)
    const { keys, meshes } = sample(p, d, i)
    for (const k of keys) record(seen, k, i)
    for (const k of meshes) record(detail, k, i)
  }
  for (const [k, spans] of detail) {
    const [a, b] = k.split('|')
    const kind = !meshRest.has(k)
      ? '新增相交'
      : spans.length > 1
        ? '接触中断后恢复'
        : spans[0][0] > 0
          ? '本路径中途接触'
          : '装配已有接触'
    if (kind !== '装配已有接触') meshAnomalies.push({ name, k, spans, kind })
    for (const [i, j] of spans)
      meshRows.push([name, owners.get(a), a, owners.get(b), b, i, j, n, kind])
  }
  for (const [k, spans] of seen) {
    if (!rest.has(k) || spans.length > 1 || spans[0][0] > 0) anomalies.push({ name, k, spans })
    for (const [i, j] of spans)
      contactRows.push([
        name,
        ...k.split('|'),
        coords(i / n).join(' / '),
        coords(j / n).join(' / '),
        i,
        j,
        n,
        stable(k) ? '固定组件间接触' : rest.has(k) ? '装配已有接触' : '新增相交',
      ])
  }
  const atEnd = Array.from(seen)
    .filter(([, s]) => s.at(-1)[1] === n)
    .map(([k]) => k)
  if (coords(1)[0] === 1)
    for (const k of atEnd) if (!stable(k)) anomalies.push({ name, k, atEnd: true })
  return { name, samples: n + 1, pairs: seen.size, remaining: atEnd.length }
}

// Compare every grouped transform on a forward and reverse scrub. Reverse
// traversal must return to the same pose even after a change of both inputs.
function reversible() {
  const state = () => items.flatMap((it) => it.matrix.elements)
  const compare = (expected) => assert.ok(state().every((v, i) => Math.abs(v - expected[i]) < 1e-9))
  for (const to of [(u) => [u, 0], (u) => [0, u], (u) => [u, 1 - u]]) {
    const forward = []
    for (let i = 0; i <= 100; i++) {
      pose(...to(i / 100))
      forward.push(state())
    }
    for (let i = 100; i >= 0; i--) {
      pose(...to(i / 100))
      compare(forward[i])
    }
    for (let i = 0; i < 50; i++) {
      pose(...to(1))
      compare(forward[100])
      pose(...to(0))
      compare(forward[0])
    }
  }
  pose(0)
  return { channels: ['layout', 'doors', 'opposed'], bidirectionalPoints: 101, cyclesEach: 50 }
}

try {
  const inventorySummary = await inventory()
  const dampers = checkDampers()
  const pipeInterfaces = checkPipes()
  const reverse = reversible()
  console.log(inventorySummary, dampers)
  const paths = []
  for (const [name, at] of [
    ['closed', (u) => [u, 0]],
    ['open', (u) => [u, 1]],
    ['together', (u) => [u, u]],
    ['swing', (u) => [0, u]],
    ['removed', (u) => [1, u]],
  ]) {
    // Include sub-percent intervals at the door seal and the seat piping.
    const steps = name === 'closed' || name === 'swing' ? 2000 : 500
    const result = line(name, steps, at)
    paths.push(result)
    console.log(result)
  }
  // The independent door channel may affect only the doors. Test all other
  // groups for invariance, then scan just the affected pairs on the full grid.
  const grid = Array.from({ length: 101 }, () => [])
  for (let i = 0; i <= 100; i++) {
    pose(i / 100, 0)
    const base = items.map((it) => it.matrix.clone())
    pose(i / 100, 1)
    for (const it of items) if (!door(it)) assert.ok(same(base[it.i], it.matrix), it.label)
    line(
      'layout@door=' + i + '/100',
      100,
      (p) => [p, i / 100],
      (p, d, j) => {
        const result = hits(p, d, true)
        grid[j][i] = result
        return result
      },
    )
  }
  // Check the same measured grid in the other direction. A collision can
  // occur when the door opens after partial removal as well as vice versa.
  for (let j = 0; j <= 100; j++) {
    line(
      'door@layout=' + j + '/100',
      100,
      (d) => [j / 100, d],
      (_p, _d, i) => grid[j][i],
    )
  }
  const report = {
    ...info,
    ...inventorySummary,
    reverse,
    dampers,
    pipeInterfaces,
    paths,
    doorGrid: 101 * 101,
    queries,
    detailedQueries,
    initialMeshPairs: meshRest.size,
    meshAnomalies,
    minY,
    initialContacts: rest.size,
    fixedContacts: [...rest].filter(stable).sort(),
    anomalies,
  }
  await csv(output + '/contacts.csv', contactRows)
  await csv(output + '/mesh-contacts.csv', meshRows)
  await writeFile(output + '/verification.json', JSON.stringify(report, null, 2) + '\n')
  console.log(
    {
      output,
      queries,
      minY,
      initial: rest.size,
      initialMeshPairs: meshRest.size,
      meshAnomalies: meshAnomalies.length,
      fixed: report.fixedContacts.length,
      anomalies: anomalies.length,
    },
    anomalies.slice(0, 5),
  )
  assert.ok(minY >= -1e-5)
  assert.equal(meshAnomalies.length, 0, 'see mesh-contacts.csv and verification.json')
  assert.equal(anomalies.length, 0, 'see contacts.csv and verification.json')
} finally {
  dispose()
  car.dispose()
}
