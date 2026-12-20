/* global window,document,performance,requestAnimationFrame,cancelAnimationFrame,MutationObserver,WebGL2RenderingContext */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { cpus, platform, release, totalmem } from 'node:os'
import { chromium, expect } from '@playwright/test'
import { bridge, inputPoint, readProducts, viewport } from '../demo/browser-check.mjs'
import { base, readOnly, label, backend, pipeline } from './local-run.mjs'

const smoke = process.argv.includes('--smoke')
const runs = smoke ? 1 : 5
const rounds = smoke ? 1 : 3
const seconds = smoke ? 3 : 30
const output = 'artifacts/graduation/acceptance/' + backend + (smoke ? '-smoke' : '-performance')
await mkdir(output, { recursive: true })
const { products } = await readProducts(base)
const report = {
  passed: false,
  smoke,
  runs,
  rounds,
  seconds,
  startedAt: new Date().toISOString(),
  base,
  backend: label,
  viewport,
  host: {
    platform: platform(),
    release: release(),
    processor: cpus()[0]?.model,
    logical: cpus().length,
    ram: totalmem(),
  },
  method:
    'Fresh Edge contexts. Cache disabled and service workers blocked. Browser and OS caches outside the network layer may persist. Navigation to matching DOM ready, then independent scene check. Continuous real mouse input. Render activity counts rAF intervals with a change in Three draw accounting. No display frame rate or total VRAM measurement.',
  cold: [],
  interaction: [],
  errors: [],
}
async function save() {
  await writeFile(output + '/report.json', JSON.stringify(report, null, 2) + '\n')
}
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-webgpu', '--enable-precise-memory-info'],
})
report.edge = browser.version()
async function openProduct(metadata, run) {
  const {
    product: { slug, presentation },
  } = metadata
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
    reducedMotion: 'no-preference',
  })
  await readOnly(context)
  const page = await context.newPage()
  page.on('pageerror', (e) => report.errors.push({ slug, run, text: e.message }))
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push({ slug, run, text: m.text().slice(0, 300) })
  })
  page.on('response', (r) => {
    if (r.status() >= 400)
      report.errors.push({ slug, run, status: r.status(), file: r.url().split('?')[0] })
  })
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.clearBrowserCache')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.setBypassServiceWorker', { bypass: true })
  await page.addInitScript((slug) => {
    performance.setResourceTimingBufferSize(5000)
    const times = (window.__loadTimes = [])
    let key
    const watch = new MutationObserver(() => {
      const stage = document.querySelector('.workbench')
      if (stage?.dataset.slug !== slug) return
      const status = stage.dataset.status
      const phase = document.querySelector('.wb-stage-status p')?.textContent?.trim() || ''
      if (key === status + phase) return
      key = status + phase
      times.push({ status, phase, ms: performance.now() })
      if (status === 'ready' || status === 'error') watch.disconnect()
    })
    watch.observe(document, {
      subtree: true,
      characterData: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-status', 'data-slug'],
    })
  }, slug)
  await page.goto(base + '/?product=' + slug + '&renderPipeline=' + pipeline, {
    waitUntil: 'domcontentloaded',
    timeout: 90000,
  })
  await expect(page.locator('.workbench')).toHaveAttribute('data-slug', slug, { timeout: 30000 })
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready', {
    timeout: 240000,
  })
  await expect(page.locator('canvas')).toHaveCount(1)
  await bridge(page, true)
  const sample = await page.evaluate(() => {
    const { renderer: r, scene, store } = window.__demo
    const roots = scene.scene.value.children.filter((n) => n.userData.workbenchProduct)
    const resources = performance.getEntriesByType('resource')
    const gpu = !!r.backend?.isWebGPUBackend
    const gl = gpu ? null : r.getContext()
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    const adapter = r.backend?.device?.adapterInfo
    return {
      ms: window.__loadTimes.find((x) => x.status === 'ready')?.ms,
      phases: window.__loadTimes,
      roots: roots.map((n) => n.userData.workbenchProduct),
      parts: store.presentation.hotspots.length,
      actual: gpu ? 'webgpu' : gl instanceof WebGL2RenderingContext ? 'webgl' : 'unknown',
      adapter: gpu
        ? {
            vendor: adapter?.vendor,
            architecture: adapter?.architecture,
            device: adapter?.device,
            description: adapter?.description,
          }
        : ext
          ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER),
      drawSize: [r.domElement.width, r.domElement.height],
      memory: { ...r.info.memory },
      heap: performance.memory?.usedJSHeapSize ?? null,
      transferBytes: resources.reduce((sum, e) => sum + e.transferSize, 0),
      models: resources
        .filter((e) => /\.glb(?:\?|$)/.test(e.name))
        .map((r) => [r.name.split('?')[0], r.encodedBodySize]),
      loadResources: resources.length,
    }
  })
  assert.ok(sample.ms > 0 && sample.models.length, slug + ' network and ready signal')
  assert.deepEqual(sample.roots, [slug])
  assert.equal(sample.actual, backend)
  assert.equal(sample.parts, presentation.hotspots.length)
  return { context, page, sample: { slug, run, ...sample } }
}
async function interact(page, slug, round) {
  await page.waitForTimeout(600)
  const point = await inputPoint(page)
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  let moves = 0
  let stats
  try {
    await page.evaluate(() => {
      const { scene, renderer: r } = window.__demo
      const camera = scene.camera.activeCamera.value
      const initial = camera.position.clone(),
        intervals = []
      const start = performance.now()
      const memory = []
      let changed = 0,
        elapsed = 0,
        last,
        prior,
        handle,
        maxTravel = 0
      const tick = () => {
        const ms = performance.now()
        if (last !== undefined) intervals.push(ms - last)
        const value = r.backend?.isWebGPUBackend ? r.info.render.calls : r.info.render.frame
        if (prior !== undefined && value !== prior) changed++
        prior = value
        last = ms
        maxTravel = Math.max(maxTravel, initial.distanceTo(camera.position))
        if (ms - start >= elapsed) {
          memory.push({
            at: ms - start,
            heap: performance.memory?.usedJSHeapSize ?? null,
            three: { ...r.info.memory },
          })
          elapsed = ms - start + 500
        }
        handle = requestAnimationFrame(tick)
      }
      window.__stopBenchmark = () => {
        cancelAnimationFrame(handle)
        const duration = performance.now() - start
        intervals.sort((a, b) => a - b)
        return {
          duration,
          maxTravel,
          rAFIntervals: intervals.length,
          renderIntervals: changed,
          activeHz: (changed * 1000) / duration,
          medianMs: intervals[Math.ceil(0.5 * intervals.length) - 1],
          p95Ms: intervals[Math.ceil(0.95 * intervals.length) - 1],
          maxMs: intervals.at(-1),
          memory,
          canvas: r.domElement === document.querySelector('canvas'),
          renderer: r === scene.renderer.instance,
          roots: scene.scene.value.children
            .filter((n) => n.userData.workbenchProduct)
            .map((n) => n.userData.workbenchProduct),
        }
      }
      tick()
    })
    const start = performance.now()
    do {
      const s = (performance.now() - start) / 1000
      await page.mouse.move(point.x + 85 * Math.sin(s * 1.1), point.y + 40 * Math.sin(s * 0.81))
      moves++
      await page.waitForTimeout(16)
    } while (performance.now() - start < seconds * 1000)
    stats = await page.evaluate(() => window.__stopBenchmark())
  } finally {
    await page.mouse.up()
  }
  assert.deepEqual(stats.roots, [slug])
  assert.ok(
    stats.duration >= seconds * 1000 && stats.canvas && stats.renderer,
    slug + ' duration or reuse',
  )
  assert.ok(
    stats.maxTravel > 0.001 && stats.renderIntervals > 0 && moves > 0,
    slug + ' active camera and renderer',
  )
  await expect(page.locator('canvas')).toHaveCount(1)
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready')
  return { slug, round, moves, ...stats }
}

try {
  for (const product of products) {
    const slug = product.product.slug
    for (let run = 1; run <= runs; run++) {
      const { context, page, sample } = await openProduct(product, run)
      try {
        report.cold.push(sample)
        await save()
        console.log(label, slug, 'load', run, Math.round(sample.ms), 'ms')
        if (run === runs) {
          for (let i = 1; i <= rounds; i++) {
            const row = await interact(page, slug, i)
            report.interaction.push(row)
            await save()
            console.log(
              label,
              slug,
              'orbit',
              i,
              'moves',
              row.moves,
              'observed render changes',
              row.activeHz.toFixed(1),
            )
          }
        }
      } finally {
        await context.close()
      }
    }
  }
  assert.deepEqual(report.errors, [])
  report.passed = true
} catch (error) {
  report.failure = String(error).slice(0, 700)
  throw error
} finally {
  await browser.close()
  report.finishedAt = new Date().toISOString()
  await save()
}
