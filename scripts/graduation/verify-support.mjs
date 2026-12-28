// Supplement the sweep test with positive fit measurements. A component can
// pass every interference test while floating far away from its mounting.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { DoubleSide, Vector3, Matrix4, Ray } from 'three'
import { readProduct, csv } from './evidence-files.mjs'
import { loadTS, hits } from './stroke-geometry.mjs'
import { loadAssembly, colliders } from './action-geometry.mjs'
import { flatTargets } from './flat-targets.mjs'

const version = process.argv[2] ?? 'v1'
assert.ok(['v1', 'v2', 'paint-study'].includes(version))
const dir = 'artifacts/graduation/mechanics/front-strike/'
const src = await loadAssembly(version)
const p = await readProduct('typewriter-kimi-v1')
const { assembleTypewriter } = await loadTS('typewriterMechanism/index')
const { pitch, teeth } = await loadTS('typewriterMechanism/escapement')
const rig = assembleTypewriter(src.parts, src.nodes, p)
const picks = await flatTargets(src, rig, p)
const targetError = Math.max(
  ...p.hotspots.map((h) =>
    new Vector3().fromArray(h.anchor).distanceTo(new Vector3().fromArray(picks.get(h.node))),
  ),
)
const rigIndex = colliders(src.nodes)
const { items, update } = rigIndex
const trans = new Matrix4(),
  data = [],
  ray = new Ray()
const point = new Vector3()
function check(label, a, b, d, max = 0.009, stage = '归位') {
  assert.ok(d > 1e-6 && d <= max, [stage, label, a, b, d, max].join(' '))
  data.push([stage, label, items[a].node.name, items[b].node.name, +d.toFixed(9), max])
}
function distance(label, i, j, max, stage) {
  const a = items[i],
    b = items[j]
  const left = {},
    right = {}
  a.geometry.boundsTree.closestPointToGeometry(
    b.geometry,
    trans.multiplyMatrices(a.inverse, b.matrix),
    left,
    right,
  )
  const gap = left.point.applyMatrix4(a.matrix).distanceTo(right.point.applyMatrix4(b.matrix))
  check(label, i, j, gap, max, stage)
}
// Detect detached submeshes even when a node has another well-seated face.
// The one intentional split under a single ID is the fork on its independent
// stationary slide. Layered trim can stand off by up to 0.003 scene units.
function subassemblies(n) {
  if (n.children.length === 1) return 1
  const epsilon = 0.003
  const pieces = colliders(
    new Map(
      n.children.map((mesh, i) => [
        i,
        {
          children: [mesh],
          userData: { partId: i },
          matrix: n.matrix,
          updateMatrix() {},
        },
      ]),
    ),
  )
  const faces = pieces.items,
    group = faces.map((f) => f.id),
    identity = new Matrix4()
  try {
    for (let i = 0; i < faces.length; i++)
      for (let j = 0; j < i; j++) {
        if (group[i] === group[j]) continue
        const a = faces[i],
          b = faces[j]
        if (!a.box.clone().expandByScalar(epsilon).intersectsBox(b.box)) continue
        if (
          !hits(a, b) &&
          !a.geometry.boundsTree.closestPointToGeometry(
            b.geometry,
            identity,
            {},
            {},
            0,
            epsilon / n.scale.x,
          )
        )
          continue
        const from = group[i]
        for (let k = 0; k < faces.length; k++) if (group[k] === from) group[k] = group[j]
      }
    return new Set(group).size
  } finally {
    pieces.dispose()
  }
}

function through(i, x, z, y = 8) {
  const a = items[i]
  ray.origin.set(x, y, z)
  ray.direction.set(0, -1, 0)
  ray.applyMatrix4(a.inverse)
  const hits = a.geometry.boundsTree
    .raycast(ray, DoubleSide)
    .map((t) => point.copy(t.point).applyMatrix4(a.matrix).y)
  assert.ok(hits.length, 'support ' + i + ' ' + x + ' ' + z)
  return hits
}
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, [x, y].join(' vs '))
try {
  assert.equal(picks.size, 572)
  if (version === 'v1') assert.ok(targetError < 1e-6)
  const ids = items.map((t) => t.id)
  assert.equal(ids.length, 572)
  for (const i of ids) assert.equal(items[i].node.userData.partId, i)
  rig.apply({})
  update()
  for (const item of items)
    assert.equal(
      subassemblies(item.node),
      item.id === 113 ? 2 : 1,
      'surface islands ' + item.node.name,
    )
  for (const [a, b, label] of [
    [96, 97, '后横盖与壳罩'],
    [97, 223, '主壳罩与底盘'],
    [98, 223, '键框与底盘'],
    [95, 103, '后挡板安装耳'],
    [103, 109, '回车杆支点'],
    [103, 107, '压纸臂端'],
    [103, 108, '刻度尺托耳'],
    [104, 105, '左短轴端'],
    [104, 106, '右短轴端'],
    [104, 107, '夹纸间隙'],
    [94, 100, '左槽架座'],
    [94, 101, '右槽架座'],
    [510, 100, '左缓冲架座'],
    [510, 101, '右缓冲架座'],
    [99, 110, '左盘座'],
    [102, 111, '右盘座'],
    [110, 112, '供带端'],
    [111, 112, '收带端'],
    [113, 112, '带叉与带面'],
    [94, 113, '升带导槽座'],
    [223, 495, '左轨架底脚'],
    [223, 496, '右轨架底脚'],
    [495, 497, '左横梁端'],
    [496, 497, '右横梁端'],
    [497, 504, '步进座底脚'],
    [497, 507, '鼓轮轴孔'],
    [502, 103, '齿条固定耳'],
    [503, 504, '小齿轮轴孔'],
    [503, 505, '星轮轴孔'],
    [504, 506, '止爪滑道'],
    [505, 506, '止爪齿隙'],
    [509, 103, '带端固定耳'],
  ])
    distance(label, a, b)
  for (const a of [515, 516, 517, 518, 99, 100, 101, 102, 511, 512]) distance('底座承托', a, 223)
  for (const [a, x, z, name] of [
    [114, 2.045, 2.7, '空格键支点'],
    [513, 3.691, -3.45, '后部横轴支点'],
  ]) {
    for (const side of [-1, 1])
      check(
        name,
        223,
        a,
        Math.min(...through(a, side * x, z)) - Math.max(...through(223, side * x, z)),
      )
  }
  for (const [a, b, z] of [
    [498, 499, -2.454],
    [501, 500, -2.993],
  ]) {
    for (const i of [495, 496]) {
      const x = items[i].node.position.x
      check('导轨下支架', i, a, Math.min(...through(a, x, z)) - Math.max(...through(i, x, z)))
    }
    for (const x of [-3.696, 0, 3.696]) {
      check('导轨与滚珠', a, b, Math.min(...through(b, x, z)) - Math.max(...through(a, x, z)))
      check('滚珠与底面', b, 103, Math.min(...through(103, x, z)) - Math.max(...through(b, x, z)))
    }
  }
  for (const [node, scale] of rig.references) {
    const i = src.nodes.get(node).userData.partId
    const xyz = items[i].geometry.getAttribute('position')
    let minY = Infinity
    for (let k = 0; k < xyz.count; k++)
      minY = Math.min(minY, point.fromBufferAttribute(xyz, k).applyMatrix4(items[i].matrix).y)
    const t = scale === 1 ? 193 : 209
    check('托盘支承', i, t, minY - Math.max(...through(t, 0, 0)), 0.0031)
  }
  const fixed = items.map((a) => a.node.position.clone())
  for (const c of rig.chains) {
    const [bar, lever, link, cap] = [c.bar, c.lever, c.link, c.cap].map((o) => o.userData.partId)
    distance('回落缓冲', bar, 510)
    distance('弧形穿轴', bar, 514)
    distance('后轴轴套', lever, 513)
    distance('键杆上端', lever, cap, 0.014)
    for (const f of [0, 0.5, 1]) {
      rig.apply({ [c.channel]: f })
      update([items[bar], items[lever], items[link], items[cap]])
      distance('上钩眼', bar, link, 0.0025, '击字 ' + f)
      distance('下钩眼', lever, link, 0.0025, '击字 ' + f)
    }
  }
  for (const id of [56, 68, 69, 81, 82, 93]) {
    const guide = [56, 69, 82].includes(id) ? 511 : 512
    for (const f of [0, 0.5, 1]) {
      rig.apply({ ['__strike_node_' + items[id].node.name]: f })
      update([items[id], items[guide]])
      distance('功能键与压簧', id, guide, 0.008, '键程 ' + f)
    }
  }
  for (let i = 0; i <= 100; i++) {
    const col = i / 10
    rig.apply({ __strike_columns: col, __strike_teeth: col })
    update([502, 503, 505, 506, 507, 508, 509].map((n) => items[n]))
    const label = '进字 ' + col
    distance('齿侧间隙', 502, 503, 0.007, label)
    distance('带鼓切点', 507, 508, 0.006, label)
    distance('牵引带锚点', 508, 509, 0.005, label)
    const d = col * pitch
    for (const n of [95, 103, 104, 105, 106, 107, 108, 109, 502, 509])
      close(fixed[n].x - items[n].node.position.x, d)
    for (const n of [499, 500]) close(fixed[n].x - items[n].node.position.x, d / 2)
    for (const n of [503, 505]) close(items[n].node.quaternion.z, Math.sin((col * Math.PI) / teeth))
    close(items[507].node.quaternion.z, Math.sin(d / 0.664))
    close(items[508].node.scale.x, 1.359 - d)
    rig.apply({ __strike_columns: 10 - col, __strike_teeth: 10 })
    close(items[505].node.quaternion.z, Math.sin((10 * Math.PI) / teeth))
    close(items[506].node.position.y, fixed[506].y)
  }
  const connected = new Set(data.flatMap((row) => row.slice(2, 4)))
  assert.equal(connected.size, 572)
  const other = src.parts.filter((a) => !connected.has(a.node)).map((a) => a.node)
  await mkdir(dir, { recursive: true })
  await csv(dir + version + '-fits.csv', [
    ['姿态', '配合', '节点一', '节点二', '表面间隙', '展示上限'],
    ...data,
  ])
  const results = {
    version,
    picked: picks.size,
    targetError,
    measurements: data.length,
    minimum: Math.min(...data.map((x) => x[4])),
    maximum: Math.max(...data.map((x) => x[4])),
    connected: connected.size,
    other,
  }
  await writeFile(dir + version + '-fits.json', JSON.stringify(results, null, 2) + '\n')
  console.log(results)
} finally {
  rigIndex.dispose()
  rig.dispose()
  src.dispose()
}
