/* global window, document, WebGL2RenderingContext */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { base, readOnly } from './local-run.mjs'
import { bridge, viewport, observeWithMouse } from '../demo/browser-check.mjs'

const out = 'artifacts/graduation/acceptance/recovery'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-webgpu'],
})
const context = await browser.newContext({
  viewport,
  serviceWorkers: 'block',
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
})
await readOnly(context)
const page = await context.newPage()
const report = {
  passed: false,
  edge: browser.version(),
  base,
  events: [],
  errors: [],
  diagnostics: [],
}
const stage = page.locator('.workbench')
const slug = 'typewriter-study'
const part = 'part-097'
const id = 'explore-layout'
let phase = 'interrupted model download',
  failedUrl
page.on('pageerror', (e) => report.errors.push({ phase, message: e.message }))
page.on('console', (m) => {
  if (m.type() === 'error') report.diagnostics.push({ phase, message: m.text().slice(0, 180) })
})
page.on('response', (r) => {
  if (r.status() >= 400 && r.url() !== failedUrl)
    report.errors.push({ phase, status: r.status(), url: r.url().split('?')[0] })
})
async function mount(backend, remember = false) {
  await expect(stage).toHaveAttribute('data-status', 'ready', { timeout: 180000 })
  await expect(page.locator('.wb-stage')).toHaveAttribute('data-render-backend', backend)
  await expect(page.locator('canvas')).toHaveCount(1)
  await bridge(page, remember)
  await page.waitForTimeout(620)
}
const snapshot = () =>
  page.evaluate((id) => {
    const { scene, motion, renderer, store, canvas } = window.__demo
    const live = scene.renderer.instance
    const gpu = !!live.backend?.isWebGPUBackend
    const cam = scene.camera.activeCamera.value
    const roots = scene.scene.value.children.filter((n) => n.userData.workbenchProduct)
    const node = roots[0]?.getObjectByName('part-097')
    return {
      actual: gpu
        ? 'webgpu'
        : live.getContext() instanceof WebGL2RenderingContext
          ? 'webgl'
          : 'other',
      sameRenderer: renderer === live,
      sameCanvas: canvas === document.querySelector('canvas'),
      roots: roots.map((n) => n.userData.workbenchProduct),
      camera: cam.matrixWorldInverse.toArray(),
      progress: motion.states.value[id]?.progress,
      playing: motion.states.value[id]?.playing,
      selected: store.selectedPart,
      pose: node ? [...node.position.toArray(), ...node.quaternion.toArray()] : [],
    }
  }, id)
async function check(before, expected, same) {
  await mount(expected)
  const after = await snapshot()
  console.log(phase, after.actual, after.progress, after.selected, after.sameRenderer)
  const delta = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))
  const cameraDelta = delta(after.camera, before.camera),
    poseDelta = delta(after.pose, before.pose)
  report.events.push({ phase, before, after, cameraDelta, poseDelta })
  assert.equal(after.actual, expected)
  assert.equal(after.sameRenderer, same)
  assert.equal(after.sameCanvas, same)
  assert.deepEqual(after.roots, [slug])
  assert.equal(after.selected, part)
  assert.equal(after.playing, false)
  assert.ok(Math.abs(after.progress - before.progress) < 1e-6)
  assert.ok(after.pose.length === 7 && poseDelta < 1e-6, 'selected pose')
  assert.ok(cameraDelta < 0.0002, 'camera matrix ' + cameraDelta)
  await bridge(page, true)
}
try {
  const pattern = '**/models/bundles/kimi-typewriter/**/model.glb*'
  await page.route(
    pattern,
    (route) => {
      failedUrl = route.request().url()
      return route.fulfill({ status: 503, body: 'Temporary test outage' })
    },
    { times: 1 },
  )
  await page.goto(base + '/?product=' + slug + '&renderPipeline=showcase', {
    waitUntil: 'domcontentloaded',
  })
  await expect(stage).toHaveAttribute('data-status', 'error', { timeout: 80000 })
  assert.ok(failedUrl)
  const retry = page.getByRole('button', { name: '重新加载', exact: true })
  await expect(retry).toBeVisible()
  await page.screenshot({ path: out + '/network-error.png' })
  const success = page.waitForResponse((r) => r.url() === failedUrl && r.ok(), { timeout: 120000 })
  await retry.click()
  await success
  await mount('webgpu', true)
  report.events.push({ phase, failedUrl, retried: true })
  await page.evaluate(
    ({ id, part }) => {
      const store = window.__demo.store
      store.motion('seek', id, 0.6)
      store.focus(part)
    },
    { id, part },
  )
  await page.waitForTimeout(1300)
  await observeWithMouse(page)
  await page.waitForTimeout(1600)
  const initial = await snapshot()
  assert.equal(initial.selected, part)
  assert.ok(Math.abs(initial.progress - 0.6) < 1e-6)
  for (const backend of ['webgpu', 'webgl']) {
    phase = 'WebGPU device loss to ' + backend
    const before = await snapshot()
    assert.equal(before.actual, 'webgpu')
    await page.evaluate(() => window.__demo.renderer.backend.device.destroy())
    await page.waitForFunction(
      () => window.__demo.canvas !== document.querySelector('canvas'),
      null,
      { timeout: 45000 },
    )
    await check(before, backend, false)
  }
  phase = 'WebGL2 context loss and restore'
  const before = await snapshot()
  await page.evaluate(() => {
    const loss = window.__demo.renderer.getContext().getExtension('WEBGL_lose_context')
    if (!loss) throw Error('WebGL context loss extension unavailable')
    window.__loss = loss
    loss.loseContext()
  })
  await expect(stage).toHaveAttribute('data-status', 'error', { timeout: 15000 })
  await page.waitForTimeout(280)
  assert.equal(
    await page.evaluate(
      () =>
        window.__demo.scene.scene.value.children.filter((x) => x.userData.workbenchProduct).length,
    ),
    0,
  )
  await page.evaluate(() => window.__loss.restoreContext())
  await check(before, 'webgl', true)
  phase = 'post-recovery input'
  await page.locator('.museum-dock').getByRole('button', { name: '整机', exact: true }).click()
  await page.waitForFunction(
    (id) => {
      const s = window.__demo.motion.states.value[id]
      return !s.playing && s.progress === 0
    },
    id,
    { timeout: 18000 },
  )
  const final = await snapshot()
  assert.equal(final.progress, 0)
  await page.screenshot({ path: out + '/restored.png' })
  report.events.push({ phase, after: final })
  assert.deepEqual(report.errors, [])
  report.passed = true
} catch (error) {
  report.failure = { phase, message: String(error).slice(0, 620) }
  await page.screenshot({ path: out + '/failure.png' }).catch(() => {})
  throw error
} finally {
  await browser.close()
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2) + '\n')
}
