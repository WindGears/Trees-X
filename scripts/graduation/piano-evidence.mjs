// Local deliverables only. Fail on stale captures, substituted models or
// missing notes, not just on missing output folders.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { archive, modelPath, productFile } from './piano-geometry.mjs'
import { csv, inside, json, output, record, sha256 } from './evidence-files.mjs'

const dir = output + '/piano',
  checks = 'artifacts/graduation/acceptance'
const records = []
async function keep(path, role, expected) {
  const item = await record(path, role, 'piano', expected)
  records.push([item.role, item.path, item.bytes, item.sha256])
  return item
}
const data = async (path) => {
  await keep(path, '核查记录')
  return json(path)
}
async function table(path, count) {
  await keep(path, '数据表')
  const lines = (await readFile(path, 'utf8')).trim().split(/\r?\n/).slice(1)
  assert.equal(lines.length, count, path)
  return lines
}
const configuration = await sha256(productFile)
const p = (await data(productFile)).presentation
const cover = await data('public/covers/showcase/piano.json')
const tile = await data('public/covers/workbench/piano-cfx-real.json')
assert.equal(cover.slug, 'piano-cfx')
assert.equal(tile.slug, cover.slug)
assert.equal(cover.edition, 'grand-action-1')
assert.equal(tile.edition, cover.edition)
assert.equal(cover.sha256, p.source.bundle.sha256)
assert.equal(tile.bundle.sha256, cover.sha256)
assert.equal(cover.images[0].file, 'piano-whole.webp')
assert.equal(cover.view, 'perspective')
assert.equal(tile.view, cover.view)
assert(p.camera.position.every((n, i) => Math.abs(cover.camera.world[12 + i] - n) < 1e-5))
const print = 'public/covers/showcase/piano-whole.webp'
const preview = 'public/covers/workbench/piano-cfx-real.png'
await keep(print, '展品库封面', cover.images[0])
await keep(preview, '后台缩略图', tile)
const thumb = await sharp(preview).removeAlpha().raw().toBuffer({ resolveWithObject: true })
assert.equal(thumb.info.width, tile.crop.width)
assert.equal(thumb.info.height, tile.crop.height)
const match = await sharp(print)
  .extract({
    ...tile.crop,
    left: tile.crop.left - cover.crop.left,
    top: tile.crop.top - cover.crop.top,
  })
  .removeAlpha()
  .raw()
  .toBuffer()
assert.equal(match.length, thumb.data.length)
let error = 0
for (let i = 0; i < match.length; i++) error += Math.abs(match[i] - thumb.data[i])
const coverError = error / match.length
assert(coverError < 3, 'Gallery and admin cover crops do not match')
const manifest = await json(modelPath + 'manifest.json')
await keep(modelPath + 'manifest.json', '原始资源包', { sha256: p.source.bundle.sha256 })
for (const f of manifest.files) await keep(inside(modelPath, f.path), '原始资源', f)
const audit = await data(archive + '/audit.json')
const plates = await data(archive + '/views.json')
const tracks = await data(dir + '/grand-action.json')
const blender = await data(dir + '/grand-action-blender.json')
const ids = p.hotspots.map((h) => h.node)
assert.equal(new Set(ids).size, 823)
assert.equal(audit.configuration, configuration)
assert.deepEqual(audit.manifest, manifest.files)
assert.equal(audit.connected, 823)
assert.equal(audit.tableHits, 823)
assert.equal(audit.pitches, 88)
assert.equal(audit.wires, 230)
assert.equal(audit.frames, 3091)
assert.equal(audit.strokeFrames, 88 * 47)
assert.deepEqual(audit.intersections, [])
assert.equal(audit.samples, 101)
assert.equal(audit.cycles, 50)
assert.equal(plates.template, configuration)
assert.equal(plates.triangles, audit.triangles)
assert.deepEqual(
  plates.views.map((v) => v.id),
  ids,
)
for (const v of plates.views) {
  for (const key of ['single', 'fit', 'study', 'source'])
    assert(v[key].exposed > 0, v.id + ' / ' + key)
}
await keep(archive + '/index.html', '离线图册')
await table(archive + '/fits.csv', audit.staticFits + audit.operatingFits)
await table(archive + '/parts.csv', ids.length)
const images = await table(archive + '/images.csv', ids.length * 4)
for (const [j, line] of images.entries()) {
  const id = ids[Math.floor(j / 4)]
  const file = 'plates/' + id + '-' + ['part', 'fit', 'study', 'source'][j % 4] + '.webp'
  const hash = line.match(/,"([0-9a-f]{64})"$/)?.[1]
  assert(hash && line.startsWith('"' + id + '",') && line.includes(',"' + file + '",'), file)
  await keep(inside(archive, file), '正交复核图', { sha256: hash })
}
assert.equal(tracks.configuration, configuration)
assert.equal(tracks.source, manifest.files.find((f) => f.path === 'model.glb').sha256)
assert.equal(tracks.entries, 823)
assert.equal(tracks.hz, 24)
assert.equal(tracks.frames, 1009)
assert.equal(tracks.triangles, audit.triangles)
assert.equal(blender.readback, true)
assert.equal(blender.geometrySHA, tracks.geometrySHA)
assert.equal(blender.configuration, configuration)
assert.equal(blender.tracks, tracks.tracks.length)
assert.equal(blender.frames, tracks.frames)
assert.equal(blender.meshes, audit.meshCount)
assert.equal(blender.tableCopies, audit.meshCount)
assert.equal(blender.faces, audit.triangles)
assert(
  blender.minPolygonArea > 0 &&
    blender.max_position_error < 1e-5 &&
    blender.max_scale_error < 1e-5 &&
    blender.min_quaternion_abs_dot > 0.99999,
)
await keep(dir + '/grand-action.glb', '网格与材质分区', { sha256: tracks.geometrySHA })
await keep(dir + '/grand-action.blend', '可回放工程', { sha256: blender.blendSHA })
const suite = await data(checks + '/admin-piano-fit/report.json')
assert(suite.passed && suite.showcase)
assert.deepEqual(suite.errors, [])
assert.deepEqual(suite.restored, ['piano-cfx'])
assert.equal(suite.products.length, 1)
const item = suite.products[0]
assert.equal(item.slug, 'piano-cfx')
assert.equal(item.action.id, 'sound-path')
assert.equal(item.suggestedView, p.guide[1].view)
assert.equal(item.pixels.length, 5)
for (const picture of item.pixels) {
  const path = inside(checks + '/admin-piano-fit', picture.file)
  // demo-admin-flow-check hashes decoded RGB. Retain the PNG hash in the
  // file manifest and verify the captured pixel values independently.
  const { data: rgb, info } = await sharp(path)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.equal(info.width, picture.width)
  assert.equal(info.height, picture.height)
  assert.equal(createHash('sha256').update(rgb).digest('hex'), picture.sha256, picture.file)
  await keep(path, '隔离库管理端')
}
for (const backend of ['webgpu', 'webgl']) {
  const here = dir + '/fitted-chapters/' + backend
  const frames = await data(here + '/frames.json')
  assert.equal(frames.length, 8)
  for (const [i, f] of frames.entries()) {
    assert.equal(f.backend, backend)
    assert.equal(f.study, 'grand-action-1')
    assert.equal(f.owners, 823)
    assert.equal(f.triangles, audit.triangles)
    assert.equal(f.manifest, p.source.bundle.sha256)
    assert.equal(f.treeVisible, audit.meshCount)
    assert.equal(f.view, p.guide[i].view)
    assert.equal(f.title, p.guide[i].title)
    assert.equal(f.progress.value, i / 7)
    const target = p.views.find((v) => v.id === f.view).position
    assert(f.position.every((v, j) => Math.abs(v - target[j]) < 1e-5))
    await keep(inside(here, f.file), backend + ' 章节画面', { sha256: f.sha256 })
  }
  const path = checks + '/piano-parts-' + backend
  const run = await data(path + '/report.json')
  assert(run.passed && run.backend === backend)
  assert.equal(run.configuration, configuration)
  assert.equal(run.entries, 823)
  assert.equal(run.canvasPick.id, 'piano-part-102')
  for (const leader of [run.flatMarker, run.assembledMarker]) {
    assert(ids.includes(leader.id))
    assert(Number.isFinite(leader.anchorErrorPx) && leader.anchorErrorPx <= 1.5)
  }
  assert.deepEqual(run.errors, [])
  assert.equal(run.notes.length, 88)
  assert.equal(new Set(run.notes.map((n) => n[0])).size, 88)
  assert(run.notes.every((n, i) => n[1] === (i < 71 ? 9 : 7)))
  assert.equal(run.pedal.heads, 71)
  assert.equal(run.sidePaused.progress, run.continuous.held.progress)
  const { check1: a, check2: b } = run.sweep
  assert.equal(a.samples, 101)
  assert.equal(b.cycles, 50)
  assert.equal(a.nodeCount, b.nodeCount)
  assert.deepEqual(
    [
      a.maxPosDelta,
      a.maxQuatDelta,
      a.maxExtraDelta,
      b.maxPosDrift,
      b.maxQuatDrift,
      b.maxExtraDrift,
    ],
    [0, 0, 0, 0, 0, 0],
  )
  const projection = await table(path + '/projection.csv', 823)
  assert(
    projection.every((row, i) => row.startsWith('"' + ids[i] + '",') && row.endsWith(',"false"')),
  )
  assert.equal(run.images.length, 8)
  for (const picture of run.images)
    await keep(inside(path, picture.file), backend + ' 访客操作', picture)
}
await csv(dir + '/fitted-evidence.csv', [['用途', '工作区相对路径', '字节', 'SHA-256'], ...records])
console.log({
  configuration,
  files: records.length,
  coverError,
  parts: ids.length,
  images: images.length,
  detailPlates: plates.views.filter((x) => x.fit.details.length).length,
})
