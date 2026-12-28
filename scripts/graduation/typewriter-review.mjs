import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { readProduct, csv, sha256 } from './evidence-files.mjs'
import { actionLedger, loadAssembly } from './action-geometry.mjs'
import { loadTS } from './stroke-geometry.mjs'
import { typewriterCopy } from './typewriter-notes.mjs'
import { plate, snapshot } from './component-views.mjs'
import { reviewBook } from './review-book.mjs'

const dir = 'artifacts/graduation/mechanics/typewriter'
const p = await readProduct('typewriter-kimi-v1')
const ledger = await actionLedger(p)
const { assembleTypewriter } = await loadTS('typewriterMechanism/index')
const { root, nodes, parts, dispose } = await loadAssembly()
const seed = await loadAssembly('v1', { shape: false })
function collect(assembly) {
  assembly.root.updateMatrixWorld(true)
  return parts.map((part) => snapshot(assembly.nodes.get(part.node).children))
}
const source = collect(seed)
seed.dispose()
const rig = assembleTypewriter(parts, nodes, p)
rig.apply({})
const fitted = collect({ root, nodes })
const partsOf = (scale) =>
  parts.filter((t) => rig.references.get(t.node) === scale).map((t) => t.id)
const lower = partsOf(1),
  upper = partsOf(rig.edition.references[1].scale)
assert.equal(lower.length, 273)
assert.equal(upper.length, 69)
const frame = {
  94: [510, 100, 101, 514, 0, 23, 43],
  95: [103, 104, 107],
  96: [95, 97, 103],
  97: [98, 223, 96],
  98: [97, 223, 114],
  99: [110, 112],
  100: [94, 510, 101],
  101: [94, 510, 100],
  102: [111, 112],
  103: [104, 105, 106, 107, 108, 109, 498, 501],
  104: [103, 107, 105, 106],
  105: [103, 104],
  106: [103, 104],
  107: [104, 103],
  108: [104, 103],
  109: [103, 105],
  110: [99, 112, 111],
  111: [102, 112, 110],
  112: [110, 111, 113, 94],
  113: [94, 112, 23],
  114: [82, 93, 223],
  193: [...lower],
  209: [...upper],
  223: [515, 516, 517, 518, 513, 511, 512, 99, 102],
  495: [496, 497, 498, 501],
  496: [495, 497, 498, 501],
  497: [495, 496, 507, 504],
  498: [499, 501, 500, 495, 496],
  499: [498, 500, 501],
  500: [498, 499, 501],
  501: [498, 499, 500, 495, 496],
  502: [503, 504, 505, 506, 509],
  503: [502, 504, 505, 506],
  504: [502, 503, 505, 506],
  505: [502, 503, 504, 506],
  506: [503, 504, 505],
  507: [497, 508, 509],
  508: [497, 507, 509],
  509: [502, 507, 508],
  510: [94, 100, 101, 23, 0, 43],
  511: [56, 69, 82],
  512: [68, 81, 93],
  513: [223, 138, 145],
  514: [94, 0, 23, 43],
}
// Add true orthographic close-ups, not resampled crops. This lets a
// millimetre-scale eye stay legible next to the full-length pull rod.
function details(i) {
  const c = rig.chains.find((c) => [c.lever, c.link, c.bar].some((n) => n.userData.partId === i))
  if (!c) return []
  const tangent = new Vector3(0.95, 0.125, 0.18).applyQuaternion(c.bearing).toArray()
  if (i === c.link.userData.partId)
    return [
      { title: '下端开口钩眼', focus: c.link.position, span: 0.041, dir: [1, 0.153, 0.148] },
      {
        title: '上端开口钩眼',
        focus: c.heel.clone().applyQuaternion(c.bearing).add(c.pivot),
        span: 0.041,
        dir: tangent,
      },
    ]
  if (i === c.lever.userData.partId)
    return [
      { title: '键杆轴套', focus: c.mount, span: 0.205, dir: [1, 0.33, 0.23] },
      { title: '连杆侧销', focus: c.link.position, span: 0.156, dir: [0.439, 0.501, 1] },
    ]
  const face = new Vector3(0, 0.075, 1.396).applyQuaternion(c.bearing).add(c.pivot)
  return [
    { title: '根部轴孔与短臂', focus: c.pivot, span: 0.124, dir: tangent },
    {
      title: '双层字模',
      focus: face,
      span: 0.263,
      dir: new Vector3(0.48, 1, 0.365).applyQuaternion(c.bearing).toArray(),
    },
  ]
}

function peers(i) {
  const row = ledger.rows.find((r) => [r.bar.id, r.key, r.lever.id, r.link].includes(i))
  if (row) return [row.key, row.lever.id, row.link, row.bar.id].filter((id) => id !== i)
  if (frame[i]) return frame[i]
  if ([56, 69, 82].includes(i)) return [511, 56, 69, 82].filter((id) => id !== i)
  if ([68, 81, 93].includes(i)) return [512, 68, 81, 93].filter((id) => id !== i)
  if (i >= 515 && i <= 518) return [223, 515, 516, 517, 518].filter((id) => id !== i)
  const tray = lower.includes(i) ? lower : upper
  assert.ok(tray.includes(i), String(i))
  const dist = (j) => fitted[i].center.distanceToSquared(fitted[j].center)
  return tray
    .filter((id) => id !== i)
    .sort((a, b) => dist(a) - dist(b))
    .slice(0, 9)
}
const vec = (v) =>
  v
    .toArray()
    .map((n) => +n.toFixed(5))
    .join(' × ')
const items = [],
  log = [],
  rows = [
    [
      '编号',
      '名称',
      '归属',
      '来源记录',
      '导入面数',
      '运行面数',
      '运行包围尺寸',
      '比例',
      '依据',
      '置信边界',
      '单件投影像素',
      '组内投影像素',
      '组内无遮挡像素',
    ],
  ]
await mkdir(dir + '/plates', { recursive: true })
for (const part of parts) {
  const i = part.id,
    h = p.hotspots[i],
    id = part.node
  const note = typewriterCopy(part, ledger, parts)
  assert.equal(h.node, id)
  assert.equal(h.description, note.description)
  assert.ok(
    new Vector3().fromArray(h.anchor).distanceTo(new Vector3().fromArray(ledger.anchors.get(id))) <
      1e-7,
  )
  const scale = rig.references.get(id)
  const others = peers(i)
  const files = ['part', 'fit', 'source'].map((key) => dir + '/plates/' + id + '-' + key + '.webp')
  const view = scale
    ? [0.19, 1, 0.197]
    : i === 503 || i === 504 || i === 505 || i === 506
      ? [0.245, 0.32, 1]
      : i >= 495 && i <= 509
        ? [0.4, 0.443, 1]
        : [1, 0.463, 0.52]
  const cur = fitted[i],
    old = source[i]
  const single = await plate(files[0], [cur], undefined, details(i))
  const around = await plate(files[1], [cur, ...others.map((id) => fitted[id])], view)
  const original = await plate(files[2], [old])
  log.push({ id, single, around, original })
  const context = scale ? '同盘邻件' : '机构位置'
  const scaleLabel = scale ? Math.round(scale * 100) + '%' : '按展品坐标'
  const ident = part.code + ' · ' + part.name
  const group = scale ? (scale === 1 ? '参考件 · 五金托盘' : '参考件 · 轮廓托盘') : h.group
  items.push({
    id,
    group,
    name: h.name,
    sub: false,
    text: h.description,
    refs: note.refs.split(' '),
    note:
      note.certainty +
      '。' +
      (scale
        ? '同盘邻件只供比较。位置和图中尺寸不能用于实物装配。'
        : '组图以整机静止姿态定位。展示间隙与转角均为模型参数。'),
    facts: {
      运行尺寸: vec(cur.extent),
      托盘比例: scaleLabel,
      三角面: old.faces + ' → ' + cur.faces,
      入口核查: '平铺拾取通过',
    },
    bindings:
      '来源索引 ' +
      ident +
      '\n' +
      context +
      ' ' +
      others
        .slice(0, 12)
        .map((k) => parts[k].node)
        .join('  ') +
      (others.length > 12 ? ' …' : '') +
      '\n标注落点 ' +
      h.anchor.join(' / '),
    images: files,
  })
  rows.push([
    id,
    h.name,
    group,
    ident,
    old.faces,
    cur.faces,
    vec(cur.extent),
    scaleLabel,
    note.refs,
    note.certainty,
    single.coverage,
    around.coverage,
    around.exposed,
  ])
  if ((i + 1) % 100 === 0) console.log(i + 1)
}
rig.dispose()
dispose()
const total = (parts) => parts.reduce((n, p) => n + p.faces, 0)
const report = {
  glb: await sha256('public/models/bundles/kimi-typewriter/v1/model.glb'),
  original: total(source),
  fitted: total(fitted),
  entries: items.length,
  views: log,
}
assert.equal(items.length, 572)
assert.equal(report.original, 1257132)
await csv(dir + '/parts.csv', rows)
await writeFile(dir + '/views.json', JSON.stringify(report, null, 2) + '\n')
await reviewBook(dir + '/index.html', {
  title: '打字机逐件复核',
  channels: ['现行单件', '机构或托盘位置', '导入时的同编号节点'],
  caption: '正交几何图 · 组图中橙色为选件，斜纹表示被遮挡的部分。各图单独取景，未加载原贴图。',
  limit:
    '尺寸以整机缩放前的模型单位表示，按 X、Y、Z 排列。导入节点与新件沿用同一编号，功能可能已经调整。342 件参考件没有经过实机装配确认。',
  links: [
    ['逐项表', dir + '/parts.csv'],
    ['配合测量', dir + '/../front-strike/v1-fits.csv'],
    ['传动链', dir + '/../strokes.csv'],
    ['图像清单', dir + '/images.csv'],
  ],
  items,
})
console.log(report.original, report.fitted)
