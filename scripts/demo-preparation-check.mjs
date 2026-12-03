/* global URL, performance, caches, Cache, navigator, crypto, Response */
import { chromium, expect } from '@playwright/test'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { bridge } from './demo/browser-check.mjs'

const base = process.env.CHECK_URL ?? 'http://127.0.0.1:5184'
if (new URL(base).origin !== 'http://127.0.0.1:5184')
  throw Error('Use the isolated 5184 production preview.')
const output = 'artifacts/system-integration/demo-preparation'
await mkdir(output, { recursive: true })
const profile = await mkdtemp(resolve(output, 'profile-'))
const context = await chromium.launchPersistentContext(profile, {
  channel: 'msedge',
  headless: true,
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
})
const page = await context.newPage()
await page.addInitScript(() => {
  window.__preparedCacheReads = []
  const match = Cache.prototype.match
  const remove = Cache.prototype.delete
  Cache.prototype.match = async function (...args) {
    const response = await match.apply(this, args)
    if (window.__preparedCacheReads.length < 1024)
      window.__preparedCacheReads.push({
        operation: 'match',
        key: typeof args[0] === 'string' ? args[0] : args[0].url,
        hit: Boolean(response),
        headers: response ? Object.fromEntries(response.headers) : undefined,
      })
    return response
  }
  Cache.prototype.delete = async function (...args) {
    if (window.__preparedCacheReads.length < 1024)
      window.__preparedCacheReads.push({
        operation: 'delete',
        key: typeof args[0] === 'string' ? args[0] : args[0].url,
      })
    return remove.apply(this, args)
  }
})
page.setDefaultTimeout(30000)
const report = { passed: false, errors: [], checks: [], requests: [], sizes: [] }
let phase = 'cover'
page.on('pageerror', (error) => report.errors.push(error.message))
page.on('request', (request) => {
  const path = new URL(request.url()).pathname
  if (path.startsWith('/models/reventon-runtime-v2/')) report.requests.push({ phase, path })
})
const button = (name) => page.getByRole('button', { name, exact: true })
async function sampleCache() {
  return page.evaluate(async () => {
    const cache = await caches.open('trees-x-prepared-assets-v1')
    const keys = await cache.keys()
    const samples = []
    for (const suffix of [
      'texture-000-linear.ktx2',
      'texture-013-linear.ktx2',
      'texture-073-linear.ktx2',
      'trace/texture-073-linear.png',
    ]) {
      const key = keys.find((key) => key.url.endsWith('/' + suffix))
      if (!key) {
        samples.push({ suffix, missing: true })
        continue
      }
      try {
        const response = await cache.match(key)
        if (!response) throw Error('No cached response')
        const bytes = await response.arrayBuffer()
        const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
          .map((value) => value.toString(16).padStart(2, '0'))
          .join('')
        samples.push({
          suffix,
          length: bytes.byteLength,
          hash,
          headers: Object.fromEntries(response.headers),
        })
      } catch (error) {
        samples.push({ suffix, error: String(error) })
      }
    }
    return samples
  })
}
try {
  await page.goto(base)
  await expect(button('开始互动')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await button('操作帮助').click()
  await expect(button('准备汽车演示')).toBeVisible()
  expect(report.requests).toEqual([])
  for (const [width, height] of [
    [1280, 720],
    [1440, 1000],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await button('准备汽车演示').scrollIntoViewIfNeeded()
    await expect(button('准备汽车演示')).toBeInViewport()
    await page.screenshot({ path: `${output}/help-${width}.png` })
    report.sizes.push({ width, height })
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  phase = 'prepare'
  const preparing = performance.now()
  await button('准备汽车演示').click()
  await expect(page.getByRole('status').filter({ hasText: '模型资源已准备' })).toBeVisible({
    timeout: 180000,
  })
  report.prepareMs = performance.now() - preparing
  report.progress = await page.locator('.museum-preparation-count').textContent()
  await expect(page.locator('canvas')).toHaveCount(0)
  report.entries = await page.evaluate(async () =>
    (await (await caches.open('trees-x-prepared-assets-v1')).keys()).map((key) => key.url),
  )
  report.storageBefore = await page.evaluate(() => navigator.storage.estimate())
  report.beforeClose = await sampleCache()
  expect(report.entries.length).toBeGreaterThan(100)
  await page.screenshot({ path: `${output}/prepared.png` })
  report.checks.push('Explicit preparation verifies source bytes without creating a Canvas.')
  phase = 'cancel'
  await button('重新检查资源').click()
  await button('取消准备').click()
  await expect(page.getByRole('status').filter({ hasText: '准备已取消' })).toBeVisible()
  phase = 'recheck'
  await button('准备汽车演示').click()
  await expect(page.getByRole('status').filter({ hasText: '模型资源已准备' })).toBeVisible({
    timeout: 180000,
  })
  const preparedPathsForRecheck = new Set(
    report.entries.map((url) =>
      new URL(url).pathname.replace(/^\/__trees_x_prepared__\/v1\/[a-f0-9]{64}/, ''),
    ),
  )
  expect(
    report.requests.filter(
      (request) => request.phase === 'recheck' && preparedPathsForRecheck.has(request.path),
    ),
  ).toEqual([])
  report.checks.push(
    'Cancel returns a truthful state; repeating preparation verifies cached bytes without downloading the package again.',
  )
  await button('关闭帮助').click()
  report.afterClose = await sampleCache()
  await button('切换展品').click()
  await page
    .locator('.museum-switch-results')
    .getByRole('button')
    .filter({ hasText: 'Reventón' })
    .click()
  phase = 'interactive'
  const started = performance.now()
  await button('开始互动').click()
  await expect(page.locator('.wb-stage')).toHaveAttribute('data-scene-status', 'ready', {
    timeout: 180000,
  })
  report.firstReadyMs = performance.now() - started
  report.afterReady = await sampleCache()
  await bridge(page, true)
  report.scene = await page.evaluate(() => ({
    webgpu: window.__demo.renderer.backend.isWebGPUBackend,
    canvasCount: document.querySelectorAll('canvas').length,
    roots: window.__demo.scene.scene.value.children
      .filter((child) => child.userData.workbenchProduct)
      .map((child) => ({
        slug: child.userData.workbenchProduct,
        bundle: child.userData.bundleVersion,
      })),
  }))
  expect(report.scene).toEqual({
    webgpu: true,
    canvasCount: 1,
    roots: [{ slug: 'reventon', bundle: 2 }],
  })
  const preparedPaths = new Set(
    report.entries.map((url) =>
      new URL(url).pathname.replace(/^\/__trees_x_prepared__\/v1\/[a-f0-9]{64}/, ''),
    ),
  )
  const downloads = report.requests.filter(
    (request) => request.phase === 'interactive' && preparedPaths.has(request.path),
  )
  report.otherStartupRequests = report.requests.filter(
    (request) => request.phase === 'interactive' && !preparedPaths.has(request.path),
  )
  expect(downloads).toEqual([])
  await expect(page.locator('.wb-stage-status')).toHaveCount(0, { timeout: 60000 })
  await page.screenshot({ path: `${output}/car-from-prepared-bytes.png` })
  report.checks.push(
    'Actual runtime-v2 loader consumes prepared geometry and texture bytes without re-downloading them.',
  )
  await button('操作帮助').click()
  report.preparedRemainingBeforeClear = await page.evaluate(
    async () => (await (await caches.open('trees-x-prepared-assets-v1')).keys()).length,
  )
  await page.evaluate(async () => {
    await (await caches.open('trees-x-unrelated-test')).put('/unrelated-test', new Response('keep'))
  })
  await button('清除演示缓存').click()
  await expect(page.getByRole('status').filter({ hasText: '已清除 Trees X' })).toBeVisible()
  expect(
    await page.evaluate(async () => (await caches.keys()).includes('trees-x-prepared-assets-v1')),
  ).toBe(false)
  expect(
    await page.evaluate(async () =>
      Boolean(await (await caches.open('trees-x-unrelated-test')).match('/unrelated-test')),
    ),
  ).toBe(true)
  await button('关闭帮助').click()
  await expect(page.locator('canvas')).toHaveCount(1)
  expect(
    await page.evaluate(() => window.__demo.renderer === window.__demo.scene.renderer.instance),
  ).toBe(true)
  report.checks.push(
    'Clearing prepared bytes preserves other caches and the current model/renderer.',
  )
  expect(report.errors).toEqual([])
  report.passed = true
} catch (error) {
  report.failure = error.stack
  await page.screenshot({ path: `${output}/failure.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  report.cacheReads = await page.evaluate(() => window.__preparedCacheReads).catch(() => [])
  report.remainingEntries = await page
    .evaluate(async () => (await (await caches.open('trees-x-prepared-assets-v1')).keys()).length)
    .catch(() => null)
  report.note =
    'Preparation covers the model package; parsing, GPU upload, shader and showroom work remain. firstReadyMs is application readiness, not proof of presentation.'
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2))
  await context.close()
  console.log(JSON.stringify(report, null, 2))
}
