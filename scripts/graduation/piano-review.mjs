// Reconstruct the old flat comparison from the same GLB without reusing its
// captions on the rebuilt mechanism. No photographs or texture exports.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Vector3, Color } from 'three'
import { archive as dir, loadPiano, productFile } from './piano-geometry.mjs'
import { configurePiano } from './piano-notes.mjs'
import { csv, json, sha256 } from './evidence-files.mjs'
import { plate, snapshot } from './component-views.mjs'
import { loadTS } from './stroke-geometry.mjs'
import { reviewBook } from './review-book.mjs'

async function legacySnapshots() {
  const { adapter, parts, show } = await loadPiano(true)
  show(7)
  try {
    return parts.map((part) => {
      const selected = []
      for (const name of part.flat)
        adapter.nodes.get(name).traverseVisible((mesh) => {
          if (!mesh.isMesh) return
          if (!mesh.morphTargetInfluences?.length) {
            selected.push(mesh)
            return
          }
          const pos = mesh.geometry.attributes.position.clone(),
            v = new Vector3()
          for (let i = 0; i < pos.count; i++) {
            mesh.getVertexPosition(i, v)
            pos.setXYZ(i, v.x, v.y, v.z)
          }
          selected.push({
            name: mesh.name,
            matrixWorld: mesh.matrixWorld,
            material: mesh.material,
            geometry: { index: mesh.geometry.index, attributes: { position: pos } },
          })
        })
      return snapshot(selected)
    })
  } finally {
    adapter.dispose()
  }
}
// Keep the authored finish boundaries readable without an HDR environment.
// This affects the diagnostic plates only, not the stage materials.
function current(list) {
  const view = snapshot(list),
    slices = []
  for (const [j, mesh] of list.entries()) {
    const face = view.surfaces[j],
      {
        attributes: { color },
        index,
      } = mesh.geometry
    if (!color || !mesh.material.vertexColors) {
      slices.push(face)
      continue
    }
    let begin = 0,
      last
    for (let i = 0; i < face.coords.length; i += 9) {
      const v = index?.getX(i / 3) ?? i / 3
      const key = color.getX(v) * 1000 + color.getY(v) * 10 + color.getZ(v)
      if (last === key) continue
      if (i) slices.at(-1).coords = face.coords.subarray(begin, i)
      begin = i
      last = key
      const rgb = new Color().fromBufferAttribute(color, v).convertLinearToSRGB()
      const colour = rgb.toArray().map((x) => Math.round(54 + 194 * x))
      slices.push({ coords: face.coords.subarray(begin), colour })
    }
  }
  view.surfaces = slices
  return view
}

const audit = await json(dir + '/audit.json')
assert.equal(audit.tableHits, 823)
assert.equal(audit.intersections.length, 0)
const old = await legacySnapshots()
const { adapter, parts, meshes, notes, used, p, show } = await loadPiano()
const description = await configurePiano(p, parts)
assert.equal(adapter.root.userData.partTriangles, audit.triangles)
const base = meshes.map(current)
const vec = (v) =>
  v
    .toArray()
    .map((x) => x.toFixed(5))
    .join(' × ')
const items = [],
  log = [],
  rows = [
    [
      '节点',
      '名称',
      '总成',
      '音名',
      '原始记录',
      '原图层',
      '原平铺面数',
      '新装配面数',
      '装配尺寸',
      '对应关系',
      '资料',
      '配合图中的其他节点',
      '单件投影像素',
      '配合图投影像素',
      '配合图无遮挡像素',
      '姿态图无遮挡像素',
      '局部放大',
    ],
  ]
const actual = new Map(),
  sections = new Map()
for (const note of notes) {
  adapter.select(parts[note.slot.front].node, 'linkage')
  show(1)
  sections.set(note.i, current([adapter.root.getObjectByName('piano-bearing-section')]))
  for (const i of Object.values(note.slot)) if (i !== undefined) actual.set(i, current(meshes[i]))
}
adapter.select()
for (let t = 0; t <= 6; t++) {
  show(t)
  for (const [i] of parts.entries())
    if (!used.has(i) && description(i).chapter === t) actual.set(i, current(meshes[i]))
}
assert.equal(actual.size, 823)
const main = (a) => a.field === 'key' || a.field === 'front'
function neighbours(i, note) {
  const v = used.get(i)
  if (!v) return note.related
  const {
    field,
    note: { slot },
  } = v
  const include = main(v)
    ? ['front', 'key', 'wippen', 'check', 'hammer', 'under']
    : field === 'damper' || field === 'under'
      ? ['key', 'under', 'damper', 'hammer']
      : field === 'tuning' || field === 'strings'
        ? ['tuning', 'strings', 'damper', 'hammer']
        : ['check', 'wippen', 'hammer', 'damper']
  return include.map((k) => slot[k]).filter((k) => k !== undefined && k !== i)
}
const profile = [0.033, 0.088, 1]
// Under the soundboard and key bed the useful face is the underside.
// Keep full scale in the overview. Insets crop the same world-space geometry.
function framing(i, address) {
  if (i === 105 || i === 240) return [0.24, -1, 0.42]
  if ([462, 533, 584].includes(i)) return [-1, -0.35, 0.25]
  if (i === 534) return [0.11, -0.18, -1]
  if ([723, 725, 726].includes(i)) return [0.77, -0.32, 1]
  if (!address) return
  return address.field === 'strings' || address.field === 'tuning' ? [0.34, 1, 0.52] : profile
}
const { course, strikeX } = await loadTS('pianoMechanism/scale')
const { hitch } = await loadTS('pianoMechanism/stringing')
function details(i, address, unit) {
  const focus = unit.center
  if (address?.field === 'tuning')
    return [
      { title: '方头与轴身', dir: [0.26, 0.32, 1], focus, span: 0.057 },
      { title: '出弦方向', dir: [-0.26, 1, 0.29], focus, span: 0.061 },
    ]
  if (address?.field === 'strings') {
    const c = course(address.note.i)
    const at = (x) => new Vector3(x, c.y, c.at(x))
    return [
      { title: '弦槌上方', dir: [0.24, 0.58, 1], focus: at(strikeX), span: 0.14 },
      { title: '挂弦钉', dir: [0.34, 0.48, 1], focus: at(hitch(c)), span: 0.088 },
    ]
  }
  if ([462, 533, 584].includes(i))
    return [
      { title: '铰链外侧', dir: [-1, 0.25, 0.18], focus, span: 0.169 },
      { title: '铰链接缝', dir: [-0.34, -0.76, -1], focus, span: 0.113 },
    ]
  if (i === 534) {
    const middle = focus.clone()
    middle.x = 0.2
    return [
      { title: '中段轴套', dir: [0.12, -0.07, -1], focus: middle, span: 0.079 },
      { title: '铰链端部', dir: [1, -0.31, -0.33], focus: middle, span: 0.073 },
    ]
  }
  if ([723, 725, 726].includes(i))
    return [
      { title: '琴腿上端', dir: [-0.3, -0.67, 1], focus, span: 0.32 },
      { title: '接板侧面', dir: [0.64, -0.1, -1], focus, span: 0.222 },
    ]
  return []
}
await mkdir(dir + '/plates', { recursive: true })
for (const [i, part] of parts.entries()) {
  const h = p.hotspots[i],
    note = description(i),
    id = part.node
  assert.equal(h.name, note.name)
  assert.equal(h.description, note.description)
  const address = used.get(i)
  const context = neighbours(i, note)
  const angle = framing(i, address)
  const group = [i, ...context]
  const files = ['part', 'fit', 'study', 'source'].map(
    (name) => dir + '/plates/' + id + '-' + name + '.webp',
  )
  const unit = base[i]
  const single = await plate(files[0], [unit])
  const fit = await plate(
    files[1],
    group.map((k) => base[k]),
    angle,
    details(i, address, unit),
  )
  const mounted = address
    ? group.map((k) => actual.get(k))
    : group.map((k) => (k === i ? actual.get(k) : base[k]))
  // For structural pieces use one consistent stage for all companions.
  if (!address) {
    show(note.chapter)
    for (const [j, k] of group.entries()) mounted[j] = current(meshes[k])
  }
  if (address && main(address)) mounted.push(sections.get(address.note.i))
  // Raising the lid moves the main hinge away from the rim. Give the
  // separation the whole frame instead of shrinking it above the insets.
  const study =
    i === 534
      ? await plate(files[2], mounted, [0.24, 0.45, -1])
      : await plate(files[2], mounted, angle, details(i, address, mounted[0]))
  assert(fit.exposed > 0 && study.exposed > 0, id + ' hidden in the installed or active view')
  const source = await plate(files[3], [old[i]])
  const peer = context.map((k) => parts[k].node).join('  ')
  const evidence =
    part.layer === 'unknown'
      ? '原记录为用途待核的照片轮廓，现仅借用编号。'
      : part.id.startsWith('BANK-') || part.id.startsWith('WIRE-LOOP-')
        ? '原记录是整段合并件，此处按音位重新设计。'
        : ''
  const pose = address ? note.pitch + ' 键击弦峰值' : p.guide[note.chapter].title
  log.push({ id, single, fit, study, source })
  items.push({
    id,
    group: h.group,
    name: h.name,
    sub: false,
    text: h.description,
    refs: note.refs.split(' '),
    note: evidence + note.certainty,
    facts: {
      音位: note.pitch ?? '共用结构',
      装配尺寸: vec(unit.extent),
      三角面: old[i].faces + ' → ' + unit.faces,
      观察姿态: pose,
    },
    bindings: '原记录 ' + part.id + ' · ' + part.name + '\n配合图 ' + peer + '\n' + pose,
    images: files,
  })
  rows.push([
    id,
    h.name,
    h.group,
    note.pitch ?? '',
    part.id,
    part.layer,
    old[i].faces,
    unit.faces,
    vec(unit.extent),
    evidence + note.certainty,
    note.refs,
    peer,
    single.coverage,
    fit.coverage,
    fit.exposed,
    study.exposed,
    fit.details.join(' / '),
  ])
  if ((i + 1) % 100 === 0) console.log(i + 1)
}
adapter.dispose()
assert.equal(items.length, 823)
assert.equal(
  base.reduce((n, m) => n + m.faces, 0),
  audit.triangles,
)
await csv(dir + '/parts.csv', rows)
await writeFile(
  dir + '/views.json',
  JSON.stringify(
    {
      template: await sha256(productFile),
      source: old.reduce((n, m) => n + m.faces, 0),
      triangles: audit.triangles,
      views: log,
    },
    null,
    2,
  ) + '\n',
)
await reviewBook(dir + '/index.html', {
  title: '三角钢琴逐件复核',
  channels: ['现行单件', '装配位置', '击弦或分层姿态', '原始平铺同编号'],
  caption:
    '正交几何图 · 配合图中橙色为选件，斜纹为遮挡处。下排小图为同一姿态的局部放大，各图独立取景，不含原贴图。',
  limit:
    '装配尺寸按模型 X、Y、Z 记录。琴键与键面击弦图附横档和轴架局部剖段。原平铺图只作索引对照。489 个未知轮廓的编号用于新件，不能据此辨认原件。音位分区与间隙是展示设计。',
  links: [
    ['逐项表', dir + '/parts.csv'],
    ['配合测量', dir + '/fits.csv'],
    ['运动复核', dir + '/audit.json'],
    ['图像清单', dir + '/images.csv'],
  ],
  items,
})
