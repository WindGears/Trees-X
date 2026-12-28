// Collect the existing two offline mesh scans and two desktop captures.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { json, readProduct } from './evidence-files.mjs'
import { reviewBook } from './review-book.mjs'
import { carCopy } from './reventon-notes.mjs'
import { loadTS } from './stroke-geometry.mjs'

const root = 'artifacts/graduation'
const mechanics = root + '/mechanics'
const dir = mechanics + '/car-v2'
const { assemblyLayers } = await loadTS('reventonLayers')
const pres = await readProduct('reventon-workbench-v1')
const capture = (backend) => root + '/acceptance/car-parts-' + backend
const backends = ['webgpu', 'webgl']
const [v1, v2] = await Promise.all(
  ['v1', 'v2'].map((v) => json(mechanics + '/car-' + v + '/verification.json')),
)
for (const scan of [v1, v2]) {
  assert.deepEqual(scan.anomalies, [])
  assert.deepEqual(scan.meshAnomalies, [])
  assert.equal(scan.doorGrid, 10201)
  assert.equal(scan.meshes, 365)
  assert.equal(scan.entries, 40)
  assert.equal(scan.sublayers, 77)
}
assert.equal(v1.fittedTriangles, v2.fittedTriangles)
assert.deepEqual(v1.paths, v2.paths)
const raw = await readFile(dir + '/components.csv', 'utf8')
assert.equal(raw, await readFile(mechanics + '/car-v1/components.csv', 'utf8'))
// evidence-files.mjs quotes every field and doubles interior quotes.
const rows = raw
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    const fields = Array.from(line.matchAll(/"((?:""|[^"])*)"(?:,|$)/g), (m) =>
      m[1].replaceAll('""', '"'),
    )
    assert.equal(fields.length, 17)
    return fields
  })
const reports = await Promise.all(backends.map((b) => json(capture(b) + '/review.json')))
for (const [i, r] of reports.entries()) {
  assert.equal(r.backend, backends[i])
  assert.equal(r.passed, true)
  assert.deepEqual(r.errors, [])
  assert.equal(r.triangles, v2.fittedTriangles)
  assert.equal(r.steps.length, rows.length)
  assert.deepEqual(
    r.parts,
    pres.hotspots.map(({ id, name, description }) => ({ id, name, description })),
  )
}
const items = rows.map((r, i) => {
  const [, id, group, node, layer, part, refs, evidence, action, description] = r
  const tag = id + '--' + (layer || 'assembly')
  const entry = pres.hotspots.find((h) => h.id === id)
  const assembly = carCopy(entry)
  const sub = layer && assemblyLayers(node).find((l) => l.id === layer)
  assert.equal(group, assembly.name)
  assert.equal(node, entry.node)
  if (layer) assert.equal(sub.name, part)
  assert.equal(description, sub ? sub.description : assembly.description)
  const names = r[16].split(' / ').sort()
  for (const report of reports) {
    const step = report.steps[i]
    assert.equal(tag, step.id + '--' + step.scope)
    assert.deepEqual(step.names, names)
    assert.equal(step.faces, Number(r[15]))
    assert.equal(step.names.length, Number(r[14]))
  }
  return {
    id: tag,
    group,
    sub: !!layer,
    parent: layer ? group + '　/　分层观察' : '整车　/　部件入口',
    name: part || group,
    text: description,
    note: layer ? assembly.description : action + '。证据范围为' + evidence + '。',
    images: backends.map((b) => capture(b) + '/' + tag + '.png'),
    refs: refs.split(' '),
    facts: {
      节点: node,
      核对范围: evidence,
      网格: r[14],
      三角面: Number(r[15]).toLocaleString('en-US'),
    },
    bindings: [
      tag,
      action,
      '装配中心　' + r[10],
      '装配尺寸　' + r[11],
      '展示中心　' + r[12],
      '展示尺寸　' + r[13],
      '',
      '覆盖网格',
      ...names,
    ].join('\n'),
  }
})
assert.equal(items.length, 117)
await reviewBook(dir + '/index.html', {
  title: 'Reventón 部件复核',
  items,
  channels: ['WebGPU', 'WebGL2'],
  caption: '点击查看实机原图。使用左右方向键翻页。',
  limit:
    '40 个入口中，16 个总成可再看 77 个子层。交线检查只覆盖采样姿态和不同运动单元之间的接触。所有尺寸均为模型单位。',
  links: [
    ['逐项表', dir + '/components.csv'],
    ['接触记录', dir + '/mesh-contacts.csv'],
    ['图像摘要', dir + '/images.csv'],
    ['五条路径', dir + '/verification.json'],
    ['建模档案', mechanics + '/index.html'],
  ],
})
