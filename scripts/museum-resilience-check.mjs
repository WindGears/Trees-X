/* global getComputedStyle, matchMedia, URL, URLSearchParams, location */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge, trackLifecycle } from './demo/browser-check.mjs'

// Run against an already running production preview. Only the two explicitly
// labelled request interceptions below alter delivery; models and metadata stay real.
const base = process.env.CHECK_URL ?? 'http://127.0.0.1:5183'
const output = process.env.MUSEUM_OUTPUT ?? 'artifacts/museum/resilience'
// showcase.ts chooses these registered runtime packages for the audited car and
// typewriter. Their persisted API config may still reference the original bundle.
const showcaseBundles = new Map()
for (const [slug, file] of [
  ['typewriter-study', 'typewriterV2Bundle.json'],
  ['reventon', 'reventonRuntimeBundle.json'],
]) {
  showcaseBundles.set(
    slug,
    JSON.parse(await readFile(new URL(`../src/lib/workbench/${file}`, import.meta.url), 'utf8')),
  )
}
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
})
const page = await context.newPage()
page.setDefaultTimeout(30000)
const report = { passed: false, cases: [], errors: [], modelRequests: [] }
const products = new Map()
page.on('pageerror', (error) => report.errors.push(error.message))
page.on('request', (request) => {
  if (/\/models\/|\.(?:glb|hdr|exr|ktx2|wasm)(?:\?|$)/.test(request.url()))
    report.modelRequests.push(request.url())
})
const button = (name) => page.getByRole('button', { name, exact: true })
const actionId = () =>
  products
    .get('typewriter-study')
    .presentation.actions.find((action) => action.motion?.program?.type === 'typewriter-layout-v1')
    ?.id

async function runCase(name, work) {
  const entry = { name, passed: false }
  report.cases.push(entry)
  const start = Date.now()
  try {
    entry.evidence = await work()
    assert.deepEqual(report.errors, [])
    entry.passed = true
  } catch (error) {
    entry.failure = String(error.stack ?? error)
    await page.screenshot({ path: `${output}/failure-${report.cases.length}.png` }).catch(() => {})
    throw error
  } finally {
    entry.elapsedMs = Date.now() - start
  }
}

async function select(slug) {
  await button('切换展品').click()
  await page
    .locator('.museum-switch-results')
    .getByRole('button')
    .filter({ hasText: products.get(slug).name })
    .click()
}

async function identity(slug, remember = false) {
  await bridge(page, remember)
  const result = await page.evaluate(() => {
    const { scene, store, canvas, renderer } = window.__demo
    return {
      slug: store.slug,
      status: store.status,
      revision: store.revision,
      urlProduct: new URLSearchParams(location.search).get('product'),
      roots: scene.scene.value.children
        .filter((node) => node.userData.workbenchProduct)
        .map((node) => ({
          slug: node.userData.workbenchProduct,
          adapter: node.userData.adapter,
          bundle: node.userData.assetBundle,
          triangles: node.userData.triangles,
        })),
      sameCanvas: document.querySelector('canvas') === canvas,
      sameRenderer: scene.renderer.instance === renderer,
      backend: scene.renderer.instance.backend?.isWebGPUBackend ? 'webgpu' : 'other',
    }
  })
  const source = products.get(slug).presentation.source
  const bundle = showcaseBundles.get(slug) ?? source.bundle
  assert.equal(result.slug, slug)
  assert.equal(result.urlProduct, slug)
  assert.equal(result.status, 'ready')
  assert.deepEqual(
    result.roots.map((root) => root.slug),
    [slug],
  )
  assert.equal(result.roots[0].adapter, source.adapter)
  assert.equal(result.roots[0].bundle, `${bundle.id}@${bundle.version}`)
  assert.ok(result.roots[0].triangles > 0)
  assert.equal(result.sameCanvas, true)
  assert.equal(result.sameRenderer, true)
  assert.equal(result.backend, 'webgpu')
  await expect(page.locator('canvas')).toHaveCount(1)
  return result
}

async function ready(slug, remember = false) {
  await expect(page.locator('.workbench')).toHaveAttribute('data-slug', slug)
  await expect(page.locator('.wb-stage')).toHaveAttribute('data-scene-status', 'ready', {
    timeout: 180000,
  })
  // First enhancement compilation can keep its departing cover visible after
  // ready. This allowance verifies completion; it is not a latency benchmark.
  await expect(page.locator('.wb-stage-status')).toHaveCount(0, { timeout: 60000 })
  return identity(slug, remember)
}

async function motionState() {
  return page.evaluate((id) => {
    const state = window.__demo.motion.states.value[id]
    return state ? { ...state } : null
  }, actionId())
}

async function settled(value, timeout = 30000) {
  await expect
    .poll(
      async () => {
        const state = await motionState()
        return Boolean(state && !state.playing && Math.abs(state.progress - value) < 0.001)
      },
      { timeout },
    )
    .toBe(true)
  return motionState()
}

async function pausedOverlay(label, selector) {
  await button('整机').click()
  await settled(0)
  await button('平铺').click()
  await expect.poll(async () => (await motionState())?.playing).toBe(true)
  await button(label).click()
  await expect(page.locator(selector)).toBeVisible()
  await expect.poll(async () => (await motionState())?.playing).toBe(false)
  const paused = await motionState()
  assert.ok(paused.progress < 0.999, 'Open overlay while chapter is still in motion')
  const camera = await page.evaluate(() =>
    window.__demo.scene.camera.activeCamera.value.position.toArray(),
  )
  await page.waitForTimeout(300)
  const held = await motionState()
  assert.equal(held.progress, paused.progress)
  assert.equal(held.target, paused.target)
  assert.equal(held.playing, false)
  assert.deepEqual(
    await page.evaluate(() => window.__demo.scene.camera.activeCamera.value.position.toArray()),
    camera,
  )
  await page.keyboard.press('Escape')
  await expect(page.locator(selector)).toHaveCount(0)
  await page.waitForTimeout(120)
  const closed = await motionState()
  assert.equal(closed.progress, paused.progress)
  assert.equal(closed.playing, false)
  await expect(button('继续')).toBeEnabled()
  await button('继续').click()
  const resumed = await settled(1)
  return { paused, held, closed, resumed, identity: await identity('typewriter-study') }
}

try {
  for (const slug of ['typewriter-study', 'piano-cfx', 'reventon']) {
    const response = await page.request.get(`${base}/api/v1/products/${slug}`)
    assert.equal(response.status(), 200)
    const product = await response.json()
    assert.equal(product.slug, slug)
    assert.equal(product.presentation.source.kind, 'glb')
    products.set(slug, product)
  }
  assert.ok(actionId(), 'Real typewriter config must expose its chapter motion')

  await runCase(
    'cover header switch defers real scene loading and library enters 3D directly',
    async () => {
      await page.goto(`${base}/?gallery=next`)
      await expect(button('开始互动')).toBeVisible()
      await select('piano-cfx')
      await expect(page.locator('.museum')).toHaveAttribute('data-gallery-mode', 'cover')
      await expect(page.locator('.museum-identity h1')).toHaveText(products.get('piano-cfx').name)
      await expect(page.locator('canvas')).toHaveCount(0)
      await page.waitForTimeout(200)
      assert.deepEqual(report.modelRequests, [])
      const requestsBeforeStart = report.modelRequests.length
      await button('展品库').click()
      await page
        .locator('.museum-card')
        .filter({ hasText: products.get('typewriter-study').name })
        .click()
      await expect(page.locator('.museum-library')).toHaveCount(0)
      await expect(page.locator('.museum')).toHaveAttribute('data-gallery-mode', 'interactive')
      return { requestsBeforeStart, initial: await ready('typewriter-study', true) }
    },
  )

  await runCase('rapid switch rejects delayed real config response', async () => {
    const pattern = '**/api/v1/products/piano-cfx'
    let release
    const gate = new Promise((resolve) => {
      release = resolve
    })
    let captured = false
    let status = null
    let outcome = 'waiting'
    let routeError = null
    const delayed = async (route) => {
      try {
        const response = await route.fetch()
        status = response.status()
        captured = true
        await gate
        try {
          await route.fulfill({ response })
          outcome = 'delivered'
        } catch (error) {
          // The old fetch is intentionally aborted by the newer selection.
          routeError = String(error)
          outcome = /abort|cancel|Invalid InterceptionId|already handled/i.test(routeError)
            ? 'cancelled'
            : 'reply-error'
        }
      } catch (error) {
        captured = true
        outcome = 'fetch-error'
        routeError = String(error)
      }
    }
    await page.route(pattern, delayed)
    try {
      await select('piano-cfx')
      await expect.poll(() => captured, { timeout: 15000 }).toBe(true)
      assert.equal(status, 200, routeError ?? 'Delayed response must come from the real API')
      await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'loading')
      await select('reventon')
      const latest = await ready('reventon')
      release()
      await expect.poll(() => outcome !== 'waiting', { timeout: 15000 }).toBe(true)
      assert.ok(['delivered', 'cancelled'].includes(outcome), routeError ?? outcome)
      await page.waitForTimeout(200)
      return {
        delayedStatus: status,
        outcome,
        routeError,
        latest,
        afterLateReply: await identity('reventon'),
      }
    } finally {
      release()
      await page.unroute(pattern, delayed)
    }
  })

  await runCase('one config failure recovers through visible reload command', async () => {
    const pattern = '**/api/v1/products/typewriter-study'
    let injected = 0
    const failOnce = async (route) => {
      if (injected++ === 0)
        await route.fulfill({
          status: 503,
          json: { message: 'Intentional acceptance-test failure' },
        })
      else await route.continue()
    }
    await page.route(pattern, failOnce)
    try {
      await select('typewriter-study')
      await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'error')
      await expect(page.locator('.wb-stage-status')).toBeVisible()
      await expect(button('重新加载')).toBeVisible()
      await expect(page.locator('.museum-controls')).toHaveCount(0)
      await expect(page.locator('canvas')).toHaveCount(1)
      const failed = await page.evaluate(() => ({
        slug: window.__demo.store.slug,
        status: window.__demo.store.status,
        revision: window.__demo.store.revision,
        error: window.__demo.store.error,
      }))
      assert.ok(failed.error)
      await button('重新加载').click()
      const recovered = await ready('typewriter-study')
      assert.ok(recovered.revision > failed.revision)
      assert.equal(injected, 2)
      return { failed, recovered, interceptedRequests: injected }
    } finally {
      await page.unroute(pattern, failOnce)
    }
  })

  await runCase('library pauses active chapter and retains checkpoint after close', () =>
    pausedOverlay('展品库', '.museum-library'),
  )
  await runCase('help pauses active chapter and retains checkpoint after close', () =>
    pausedOverlay('操作帮助', '.museum-help'),
  )

  await runCase(
    'reduced motion reaches real chapter endpoints and clears interface tweens',
    async () => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      assert.equal(
        await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
        true,
      )
      await button('整机').click()
      const whole = await settled(0, 3000)
      await button('平铺').click()
      const flat = await settled(1, 3000)
      await button('视角').click()
      await expect(page.locator('.museum-inspector')).toBeVisible()
      const inspector = await page.locator('.museum-inspector').evaluate((element) => ({
        opacity: getComputedStyle(element).opacity,
        transform: element.style.transform,
        inert: element.hasAttribute('inert'),
        hidden: element.getAttribute('aria-hidden'),
      }))
      assert.deepEqual(inspector, { opacity: '1', transform: '', inert: false, hidden: null })
      await page.keyboard.press('Escape')
      await expect(page.locator('.museum-inspector')).toHaveCount(0)
      await expect(button('视角')).toBeFocused()
      await button('展品库').click()
      await expect(page.locator('.museum-library')).toBeVisible()
      const library = await page.locator('.museum-library').evaluate((element) => ({
        opacity: getComputedStyle(element).opacity,
        transform: element.style.transform,
        inert: element.hasAttribute('inert'),
      }))
      assert.deepEqual(library, { opacity: '1', transform: '', inert: false })
      await page.keyboard.press('Escape')
      await expect(page.locator('.museum-library')).toHaveCount(0)
      await expect(button('展品库')).toBeFocused()
      return { whole, flat, inspector, library, identity: await identity('typewriter-study') }
    },
  )

  await runCase(
    'cover releases tracked scene and history reentry creates one new host',
    async () => {
      await trackLifecycle(page)
      await page.evaluate(() => {
        window.__museumPreviousHost = {
          canvas: window.__demo.canvas,
          renderer: window.__demo.renderer,
          lifecycle: window.__demo.lifecycle,
        }
      })
      await button('更多操作').click()
      await button('回到封面').click()
      await expect(page.locator('canvas')).toHaveCount(0, { timeout: 20000 })
      await expect(button('开始互动')).toBeVisible()
      const released = await page.evaluate(() =>
        window.__museumPreviousHost.lifecycle.roots.map((entry) => {
          const root = entry.root.deref()
          return {
            slug: entry.slug,
            detached: !root || (!root.parent && root.children.length === 0),
            resources: entry.resources,
            disposed: entry.disposed,
          }
        }),
      )
      assert.ok(released.length > 0)
      for (const entry of released) {
        assert.equal(entry.detached, true)
        assert.ok(entry.resources.geometry > 0)
        assert.deepEqual(entry.disposed, entry.resources)
      }
      await page.goBack()
      const reentered = await ready('typewriter-study', true)
      const newHost = await page.evaluate(() => ({
        newCanvas: window.__demo.canvas !== window.__museumPreviousHost.canvas,
        newRenderer: window.__demo.renderer !== window.__museumPreviousHost.renderer,
      }))
      assert.deepEqual(newHost, { newCanvas: true, newRenderer: true })
      await page.goForward()
      await expect(page.locator('canvas')).toHaveCount(0, { timeout: 20000 })
      await expect(button('开始互动')).toBeVisible()
      return {
        released,
        reentered,
        newHost,
        finalCanvasCount: await page.locator('canvas').count(),
      }
    },
  )

  assert.deepEqual(report.errors, [])
  report.passed = true
} catch (error) {
  report.failure = String(error.stack ?? error)
  throw error
} finally {
  await context.close()
  await browser.close()
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2))
}
console.log(
  JSON.stringify(
    {
      passed: report.passed,
      cases: report.cases.map(({ name, passed, elapsedMs }) => ({ name, passed, elapsedMs })),
      errors: report.errors,
      report: `${output}/report.json`,
    },
    null,
    2,
  ),
)
