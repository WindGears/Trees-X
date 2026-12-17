/* global window, requestAnimationFrame, document */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge, viewport } from '../demo/browser-check.mjs'
import { localAuditOrigin } from '../reventon-performance/audit-origin.mjs'

const base = localAuditOrigin(process.env.CHECK_URL ?? 'http://127.0.0.1:5181')
const folder = 'artifacts/graduation/models/piano/chapters'
await mkdir(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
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
await page.route('**/api/v1/**', (route) => {
  const req = route.request()
  if (req.method() === 'GET') return route.continue()
  if (req.url().endsWith('/api/v1/explorations')) return route.fulfill({ status: 204 })
  return route.abort()
})
try {
  await page.goto(base + '/?product=piano-cfx&renderPipeline=showcase', {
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
      const { scene } = window.__demo
      for (let i = 0; i < 6; i++) await new Promise((done) => requestAnimationFrame(done))
      const renderer = scene.renderer.instance
      if (!renderer.backend?.isWebGPUBackend) throw Error('Expected WebGPU')
      await renderer.backend.device.queue.onSubmittedWorkDone()
      const root = scene.scene.value.children.find((n) => n.userData.workbenchProduct)
      const nodes = new Set()
      let surfaces = 0,
        treeVisible = 0
      const assigned = (node) => /^piano-(surface|edge)-[0-9]+$/.test(node.name)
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
        slug: root.userData.workbenchProduct,
        manifest: root.userData.bundleSha256,
        surfaces,
        owners: nodes.size,
        treeVisible,
        canvas: [document.querySelector('canvas').width, document.querySelector('canvas').height],
      }
    })
    console.log(i, guide.view, counts.surfaces, counts.owners, counts.treeVisible)
    assert.equal(counts.slug, 'piano-cfx')
    assert.equal(counts.surfaces, 5548)
    assert.equal(counts.owners, 823)
    assert.ok(counts.treeVisible > 0)
    const file = i + 1 + '-' + guide.view + '.png'
    await page.locator('canvas').screenshot({ path: folder + '/' + file })
    frames.push({ file, ...guide, ...counts })
  }
  assert.deepEqual(errors, [])
  await writeFile(folder + '/frames.json', JSON.stringify(frames, null, 2) + '\n')
} finally {
  await browser.close()
}
