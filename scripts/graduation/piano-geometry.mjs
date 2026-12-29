// Offline checks exercise the production loader and the exact fitted adapter.
// Geometry and material bindings are real. Bitmap decoding is left to browser QA.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { json, sha256 } from './evidence-files.mjs'
import { loadTS } from './stroke-geometry.mjs'

export const modelPath = 'public/models/bundles/kimi-piano/v1/'
export const productFile = 'server/src/main/resources/presentations/piano-kimi-v1.json'
export const archive = 'artifacts/graduation/mechanics/piano'
export async function loadPiano(legacy = false) {
  const cfg = await json(productFile),
    p = cfg.presentation
  const manifest = await json(modelPath + 'manifest.json')
  assert.equal(await sha256(modelPath + 'manifest.json'), p.source.bundle.sha256)
  for (const f of manifest.files) assert.equal(await sha256(modelPath + f.path), f.sha256)
  const rig = await json(modelPath + 'rig.json'),
    parts = rig.parts
  const { bindPiano } = await loadTS('pianoAdapter')
  const { register } = await loadTS('pianoMechanism/register')
  const { notes, used, rest } = register(parts)
  const data = await readFile(modelPath + 'model.glb')
  const saveSelf = globalThis.self,
    saveImage = globalThis.createImageBitmap
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} })
  let gltf
  try {
    gltf = await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
      '',
    )
  } finally {
    if (saveSelf === undefined) delete globalThis.self
    else globalThis.self = saveSelf
    if (saveImage === undefined) delete globalThis.createImageBitmap
    else globalThis.createImageBitmap = saveImage
  }
  const { scene, animations } = gltf
  if (legacy) p.views = p.views.filter((v) => v.id !== 'piano-key-action')
  const resources = new Set()
  scene.traverse((o) => {
    if (o.geometry) resources.add(o.geometry)
    for (const m of [o.material].flat().filter(Boolean)) {
      if (resources.has(m)) continue
      resources.add(m)
      for (const value of Object.values(m)) if (value?.isTexture) resources.add(value)
    }
  })
  const adapter = bindPiano(cfg, p.source, scene, animations, rig, () => {
    for (const entry of resources) entry.dispose()
    resources.clear()
  })
  const show = (t) => {
    adapter.pose['sound-path'] = t / 7
    adapter.apply()
  }
  const main = adapter.root.getObjectByName('piano-fitted-study')
  const table = adapter.root.getObjectByName('piano-parts-table')
  if (legacy) assert(!main && !table)
  else assert(main && table)
  const meshes = main?.children.map((o) => o.children)
  const flat = main?.children.map(() => [])
  if (table) for (const o of table.children) flat[Number(o.userData.pianoPart.slice(11))].push(o)
  return {
    adapter,
    show,
    main,
    table,
    meshes,
    flat,
    product: cfg,
    p,
    parts,
    notes,
    used,
    rest,
    manifest,
  }
}
