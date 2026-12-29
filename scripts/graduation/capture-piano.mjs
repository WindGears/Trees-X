/* global window, requestAnimationFrame, document */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge, viewport } from '../demo/browser-check.mjs'
import { base, backend, pipeline, readOnly } from './local-run.mjs'
import { json, readProduct, sha256 } from './evidence-files.mjs'
const config = await readProduct('piano-kimi-v1')
const expected = await json('artifacts/graduation/mechanics/piano/audit.json')
const folder = 'artifacts/graduation/models/piano/fitted-chapters/' + backend
await mkdir(folder, { recursive: true })
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-webgpu'],
})
const page = await browser.newPage({
  viewport,
  deviceScaleFactor: 1,
  reducedMotion: 'reduce',
  serviceWorkers: 'block',
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200))
})
await readOnly(page.context())
try {
  await page.goto(base + '/?product=piano-cfx&renderPipeline=' + pipeline, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready', {
    timeout: 150000,
  })
  await expect(page.locator('canvas')).toHaveCount(1)
  await bridge(page, true)
  await page.addStyleTag({
    content: 'body *{visibility:hidden!important}canvas{visibility:visible!important}',
  })
  const frames = []
  for (let i = 0; i < 8; i++) {
    const guide = await page.evaluate((i) => {
      const { store } = window.__demo
      const { view, progress, title } = store.presentation.guide[i]
      store.motion('seek', progress.actionId, progress.value)
      store.view(view)
      return { view, progress, title }
    }, i)
    assert.equal(guide.progress.actionId, 'sound-path')
    assert.equal(guide.title, config.guide[i].title)
    assert.equal(guide.view, config.guide[i].view)
    const camera = config.views.find((view) => view.id === guide.view)
    assert.ok(Math.abs(guide.progress.value - i / 7) < 1e-9)
    await page.waitForFunction(
      ({ view, progress }) => {
        const { scene, store, motion } = window.__demo
        const expected = store.presentation.views.find((v) => v.id === view)
        return (
          Math.abs(motion.snapshot()[progress.actionId].progress - progress.value) < 1e-6 &&
          scene.camera.activeCamera.value.position
            .toArray()
            .every((v, j) => Math.abs(v - expected.position[j]) < 1e-5)
        )
      },
      guide,
      { timeout: 20000 },
    )
    const counts = await page.evaluate(async () => {
      const position = window.__demo.scene.camera.activeCamera.value.position.toArray()
      const { scene } = window.__demo
      for (let i = 0; i < 6; i++) await new Promise((done) => requestAnimationFrame(done))
      const renderer = scene.renderer.instance
      const gpu = !!renderer.backend?.isWebGPUBackend
      if (gpu) await renderer.backend.device.queue.onSubmittedWorkDone()
      else if (
        !renderer.getContext().getParameter(renderer.getContext().VERSION).includes('WebGL 2')
      )
        throw Error('Expected WebGL2')
      const root = scene.scene.value.children.find((n) => n.userData.workbenchProduct)
      const nodes = new Set()
      let surfaces = 0,
        treeVisible = 0
      const assigned = (node) => node.isMesh && typeof node.userData.pianoPart === 'string'
      root.traverse((node) => {
        if (assigned(node)) {
          surfaces++
          nodes.add(node.userData.pianoPart)
        }
      })
      root.traverseVisible((node) => {
        if (assigned(node)) treeVisible++
      })
      return {
        backend: gpu ? 'webgpu' : 'webgl',
        position,
        slug: root.userData.workbenchProduct,
        study: root.userData.pianoMechanism,
        triangles: root.userData.partTriangles,
        manifest: root.userData.bundleSha256,
        surfaces,
        owners: nodes.size,
        treeVisible,
        canvas: [document.querySelector('canvas').width, document.querySelector('canvas').height],
      }
    })
    console.log(i, guide.view, counts.surfaces, counts.owners, counts.treeVisible)
    assert(counts.position.every((v, j) => Math.abs(v - camera.position[j]) < 1e-5))
    assert.equal(counts.slug, 'piano-cfx')
    assert.equal(counts.backend, backend)
    assert.equal(counts.study, 'grand-action-1')
    assert.equal(counts.triangles, expected.triangles)
    assert.equal(counts.surfaces, expected.meshCount * 2)
    assert.equal(counts.owners, 823)
    assert.equal(counts.treeVisible, expected.meshCount)
    const file = i + 1 + '-' + guide.view + '.png'
    await page.locator('canvas').screenshot({ path: folder + '/' + file })
    frames.push({ file, sha256: await sha256(folder + '/' + file), ...guide, ...counts })
  }
  assert.deepEqual(errors, [])
  await writeFile(folder + '/frames.json', JSON.stringify(frames, null, 2) + '\n')
} finally {
  await browser.close()
}
