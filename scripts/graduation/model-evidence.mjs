import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { csv, inside, json, output, readProduct, record } from './evidence-files.mjs'

// This offline audit deliberately requires the complete local car sources.
// It never downloads assets and is independent of the web application's startup.
const [typewriter, piano, car] = await Promise.all(
  ['typewriter-kimi-v1', 'piano-kimi-v1', 'reventon-workbench-v1'].map(readProduct),
)
const bundle = (n) => json('src/lib/workbench/' + n + 'Bundle.json')
const inputs = [
  ['typewriter/v1', typewriter.source.bundle, 2],
  ['typewriter/v2', await bundle('typewriterV2'), 9],
  ['typewriter/paint-study', await bundle('typewriterPaint'), 10],
  ['piano/v1', piano.source.bundle, 2],
  ['reventon/original', car.source.bundle, 77],
  ['reventon/runtime-v2', await bundle('reventonRuntime'), 150],
]
const models = new Map(),
  rows = [],
  counts = []
await mkdir(output, { recursive: true })
for (const [name, ref, expected] of inputs) {
  assert.match(ref.manifest, /^\/models\//)
  const path = inside('public', ref.manifest.slice(1))
  rows.push(await record(path, 'manifest', name, ref))
  const manifest = await json(path)
  assert.equal(manifest.id, ref.id)
  assert.equal(manifest.version, ref.version)
  assert.equal(manifest.files.length, expected)
  assert.equal(new Set(manifest.files.map((f) => f.path)).size, expected)
  let bytes = 0
  for (const file of manifest.files) {
    assert.match(file.sha256, /^[a-f0-9]{64}$/)
    const info = await record(inside(dirname(path), file.path), file.role, name, file)
    bytes += info.bytes
    rows.push(info)
  }
  const primary = manifest.files.find((f) => f.path === manifest.entry)
  assert.ok(primary, name)
  models.set(name, primary.sha256)
  counts.push({ name, files: expected, bytes, manifest: ref.sha256, model: primary.sha256 })
  console.log(name, expected, bytes)
}
const data = (f) => json(inside(output, f))
const keep = async (f, role, sha256) =>
  rows.push(await record(inside(output, f), role, 'local', sha256 ? { sha256 } : undefined))
if (process.argv.includes('--local')) {
  for (const [name] of inputs.slice(0, 3)) {
    const info = await data(name + '/formation.json')
    assert.equal(info.edition, 'rolled-shoulders-v1')
    assert.equal(info.source, models.get(name))
    assert.equal(info.surfaces.length, 7)
    await keep(name + '/model.glb', 'formed-model', info.derivative)
    await keep(name + '/rig.json', 'copied-rig', info.rig)
    await keep(name + '/formation.json', 'geometry-report')
    for (const image of info.images)
      await keep(name + '/' + image.uri, 'copied-texture', image.sha256)
  }
  for (const label of ['before', 'after']) {
    const report = await data('typewriter/' + label + '-blender.json')
    assert.equal(report.semanticParts, 572)
    assert.equal(report.normalExceptions, 0)
    if (label === 'after') {
      assert.equal(report.comparison.added, 0)
      assert.equal(report.comparison.keyLeverBarContacts, 0)
    }
    await keep('typewriter/' + label + '-blender.json', 'mesh-report')
    await keep('typewriter/' + label + '.blend', 'inspection')
  }
  const pi = await data('piano/blender.json')
  assert.equal(pi.inputs.find((f) => f.path === 'model.glb').sha256, models.get('piano/v1'))
  assert.equal(pi.units, 823)
  assert.equal(pi.rawGeometry.badLengths, 0)
  const frames = await data('piano/chapters/frames.json')
  assert.equal(frames.length, 8)
  for (const [i, frame] of frames.entries()) {
    assert.equal(frame.manifest, piano.source.bundle.sha256)
    assert.equal(frame.owners, 823)
    assert.equal(frame.view, piano.guide[i].view)
    assert.equal(frame.progress.value, piano.guide[i].progress.value)
    assert.equal(frame.treeVisible, pi.opacityMasks[i].surfaceMask)
    await keep('piano/chapters/' + frame.file, 'desktop-chapter')
  }
  await keep('piano/chapters/frames.json', 'chapter-poses')
  await keep('piano/blender.json', 'mesh-report')
  await keep('piano/assembly.blend', 'inspection')
  const ca = await data('reventon/unbadged-v2.json')
  const blender = await data('reventon/unbadged-v2-blender.json')
  assert.equal(ca.sourceSHA, models.get('reventon/original'))
  assert.equal(ca.triangles, blender.triangles)
  assert.equal(ca.meshes, blender.mesh_objects)
  await keep('reventon/unbadged-v2.glb', 'derived-local-only', ca.derivativeSHA)
  await keep('reventon/unbadged-v2-geometry.glb', 'geometry-only-local')
  await keep('reventon/unbadged-v2-geometry.blend', 'inspection-local')
  await keep('reventon/unbadged-v2-blender.json', 'mesh-report')
  await keep('reventon/unbadged-v2.json', 'geometry-report')
  const fitted = await data('reventon/fitted-study-blender.json')
  const study = await data('reventon/fitted-study.json')
  assert.equal(study.hash, models.get('reventon/runtime-v2'))
  assert.equal(study.geometrySHA, fitted.geometrySHA)
  assert.equal(fitted.triangles, study.fittedTriangles)
  assert.equal(fitted.groups, 101)
  assert.equal(fitted.animated, 95)
  assert.equal(fitted.frames, 401)
  assert.ok(fitted.max_position_error < 0.00001 && fitted.min_quaternion_abs_dot > 0.99999)
  await keep('reventon/fitted-study.glb', 'geometry-only-local', fitted.geometrySHA)
  await keep('reventon/fitted-study.json', 'pose-samples-local')
  await keep('reventon/fitted-study.blend', 'inspection-local')
  await keep('reventon/fitted-study-blender.json', 'pose-check')
}
if (process.argv.includes('--comparisons')) {
  assert.ok(process.argv.includes('--local'), '--comparisons requires --local')
  const pairs = await data('comparisons/records.json')
  assert.equal(pairs.length, 11)
  const keys = new Set()
  for (const item of pairs) {
    assert.equal(item.images.length, 2)
    assert.notEqual(item.images[0].sha256, item.images[1].sha256)
    for (const image of item.images) {
      assert.ok(!keys.has(image.name))
      keys.add(image.name)
      await keep('comparisons/' + image.name, 'comparison-local', image.sha256)
    }
  }
  await keep('comparisons/index.html', 'comparison-viewer')
  await keep('comparisons/records.json', 'comparison-records')
}
const prefix = process.argv.includes('--local') ? 'archive' : 'inputs'
const fields = ['scope', 'role', 'path', 'bytes', 'sha256']
await csv(output + '/' + prefix + '.csv', [fields, ...rows.map((row) => fields.map((k) => row[k]))])
await writeFile(
  output + '/' + prefix + '.json',
  JSON.stringify({ packages: counts, artifacts: rows }, null, 2) + '\n',
)
console.log(prefix, rows.length, 'records')
