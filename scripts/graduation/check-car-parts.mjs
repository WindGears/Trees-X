/* global window,document,performance */
// Exercise all visitor-facing selectors against a local running deployment.
// Check the geometry actually reaching the camera, not the count of buttons.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge, viewport } from '../demo/browser-check.mjs'
import { base, backend, readOnly, pipeline } from './local-run.mjs'
import { loadTS } from './stroke-geometry.mjs'
import { csv, readProduct } from './evidence-files.mjs'

const { assemblyLayers } = await loadTS('reventonLayers')
const product = await readProduct('reventon-workbench-v1')
const out = 'artifacts/graduation/acceptance/car-parts-' + backend
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-webgpu'],
})
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: 1,
  serviceWorkers: 'block',
  reducedMotion: 'no-preference',
})
await readOnly(context)
const page = await context.newPage()
const report = { base, backend, browser: browser.version(), passed: false, errors: [], steps: [] }
page.on('pageerror', (e) => report.errors.push(e.message.slice(0, 220)))
page.on('console', (m) => {
  if (m.type() === 'error' || /GL_OUT_OF_MEMORY|CONTEXT_LOST|not found on geometry/.test(m.text()))
    report.errors.push(m.text().slice(0, 200))
})
const button = (loc, name) => loc.getByRole('button', { name, exact: true })
const detail = page.locator('.museum-inspector')
const car = detail.locator('.car-part')
const photo = async (name) => page.screenshot({ path: out + '/' + name + '.png', timeout: 15000 })
const rows = [
  ['入口', '组件', '子层', '子层名', '可见网格', '三角面', '左', '上', '右', '下', '截图'],
]
async function inspect(h, layer) {
  const scope = layer?.id ?? 'assembly'
  await button(car, layer?.name ?? '单独查看').click()
  await expect(car.locator('p')).toHaveText(layer?.description ?? h.description)
  await expect(button(car, layer?.name ?? '放回整车')).toHaveAttribute('aria-pressed', 'true')
  await page.waitForFunction(
    ({ id, scope }) =>
      window.__demo.store.selectedPart === id && window.__demo.store.partScope === scope,
    { id: h.id, scope },
  )
  await page.waitForTimeout(1050)
  const state = await page.evaluate(() => {
    const { scene, renderer, canvas } = window.__demo
    const camera = scene.camera.activeCamera.value
    const root = scene.scene.value.children.find((n) => n.userData.workbenchProduct)
    const model = root.getObjectByName('Reventon__Studio_Validation')
    const v = camera.position.clone()
    const names = []
    const badBoxes = new Set()
    let faces = 0,
      minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity
    model.traverse((m) => {
      if (!m.isMesh || !m.visible || !camera.layers.test(m.layers)) return
      const idx = m.geometry.index,
        pos = m.geometry.attributes.position
      const box = m.geometry.boundingBox?.clone().expandByScalar(1e-5)
      names.push(m.name)
      faces += idx.count / 3
      for (let i = 0; i < idx.count; i++) {
        v.fromBufferAttribute(pos, idx.getX(i))
        if (!box?.containsPoint(v)) badBoxes.add(m.name)
        v.applyMatrix4(m.matrixWorld).project(camera)
        minX = Math.min(minX, v.x)
        maxX = Math.max(maxX, v.x)
        minY = Math.min(minY, v.y)
        maxY = Math.max(maxY, v.y)
        minZ = Math.min(minZ, v.z)
        maxZ = Math.max(maxZ, v.z)
      }
    })
    const bounds = canvas.getBoundingClientRect()
    const pane = document.querySelector('.museum-inspector').getBoundingClientRect()
    const left = bounds.x + ((1 + minX) * bounds.width) / 2
    const right = bounds.x + ((1 + maxX) * bounds.width) / 2
    const top = bounds.y + ((1 - maxY) * bounds.height) / 2
    const bottom = bounds.y + ((1 - minY) * bounds.height) / 2
    return {
      names: names.sort(),
      badBoxes: [...badBoxes],
      paneCount: root
        .getObjectByName('workbench-highlight-overlay')
        .children.filter((m) => m.visible).length,
      faces,
      ndc: [minX, minY, maxX, maxY, minZ, maxZ],
      rect: [left, top, right, bottom].map(Math.round),
      centreUnderPanel:
        (left + right) / 2 >= pane.left &&
        (left + right) / 2 <= pane.right &&
        (top + bottom) / 2 >= pane.top &&
        (top + bottom) / 2 <= pane.bottom,
      same:
        renderer === scene.renderer.instance &&
        canvas === document.querySelector('canvas') &&
        document.querySelectorAll('canvas').length === 1,
    }
  })
  const name = h.id + '--' + scope
  const file = name + '.png'
  report.steps.push({ id: h.id, scope, ...state })
  await photo(name)
  assert.deepEqual(
    state.names,
    report.registry[h.node].filter((n) => !layer || layer.matches.test(n)).sort(),
    name,
  )
  assert.ok(state.names.length > 0 && state.faces > 0 && state.same, name)
  if (state.badBoxes.length)
    report.errors.push(name + ' incorrect bounds ' + state.badBoxes.join(','))
  const pane =
    ['lens', 'glass', 'window'].includes(scope) ||
    (scope === 'assembly' && /^(windshield|quarter_window_)/.test(h.id))
  if (state.paneCount !== Number(pane))
    report.errors.push(name + ' unexpected pane count ' + state.paneCount)
  if (state.centreUnderPanel) report.errors.push(name + ' under panel')
  if (!state.ndc.every((x) => Number.isFinite(x) && Math.abs(x) < 1.005))
    report.errors.push(name + ' clipped ' + state.ndc.join(','))
  rows.push([
    h.id,
    h.name,
    scope,
    layer?.name ?? '完整总成',
    state.names.length,
    state.faces,
    ...state.rect,
    file,
  ])
}
try {
  await page.goto(base + '/?product=reventon&renderPipeline=' + pipeline, {
    waitUntil: 'domcontentloaded',
  })
  await page.waitForFunction(
    () => ['ready', 'error'].includes(document.querySelector('.workbench')?.dataset.status),
    null,
    { timeout: 240000 },
  )
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready')
  await expect(page.locator('.wb-stage')).toHaveAttribute('data-render-backend', backend)
  await bridge(page, true)
  await page.waitForTimeout(1100)
  const start = await page.evaluate(() => {
    const { scene, store } = window.__demo
    const root = scene.scene.value.children.find((n) => n.userData.workbenchProduct)
    const model = root.getObjectByName('Reventon__Studio_Validation')
    const registry = {}
    model.traverse((m) => {
      if (m.isMesh) (registry[m.parent.name] ??= []).push(m.name)
    })
    return {
      registry,
      readyObservationMs: performance.now(),
      triangles: root.userData.displayTriangles,
      edition: root.userData.displayEdition,
      parts: store.presentation.hotspots.map(({ id, name, description }) => ({
        id,
        name,
        description,
      })),
    }
  })
  Object.assign(report, start)
  assert.equal(start.triangles, 1500353)
  assert.equal(start.edition, 'unbadged-v2')
  assert.deepEqual(
    start.parts,
    product.hotspots.map(({ id, name, description }) => ({ id, name, description })),
  )
  assert.equal(Object.values(report.registry).flat().length, 365)
  await photo('home')
  await button(page.locator('.museum-tools'), '部件').click()
  let count = 0
  for (const h of product.hotspots) {
    await detail.getByLabel('查找部件', { exact: true }).fill(h.name)
    await button(detail, h.name).click()
    await expect(detail.getByRole('heading', { name: h.name, exact: true })).toBeVisible()
    const layers = assemblyLayers(h.node)
    await expect(car.locator('.car-layers button')).toHaveCount(layers.length)
    await inspect(h)
    for (const layer of layers) await inspect(h, layer)
    await button(car, '放回整车').click()
    await expect(button(car, '单独查看')).toBeVisible()
    await button(car, '部件列表').click()
    console.log(++count, h.id, layers.length, report.steps.length)
  }
  assert.equal(report.steps.length, 117)
  assert.equal(
    report.steps.filter((x) => x.scope === 'assembly').reduce((n, r) => n + r.faces, 0),
    1500353,
  )
  assert.deepEqual(report.errors, [])
  report.passed = true
} finally {
  await browser.close()
  await csv(out + '/review.csv', rows)
  await writeFile(out + '/review.json', JSON.stringify(report, null, 2) + '\n')
}
