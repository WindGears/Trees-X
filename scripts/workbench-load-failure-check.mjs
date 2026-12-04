/* global URL */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge } from './demo/browser-check.mjs'

const base = process.env.CHECK_URL ?? 'http://127.0.0.1:5184'
if (new URL(base).origin !== 'http://127.0.0.1:5184')
  throw Error('Use the isolated production preview at 127.0.0.1:5184.')
const output = 'artifacts/system-integration/load-failure'
await mkdir(output, { recursive: true })
const report = { passed: false, errors: [], evidence: {} }
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
page.on('pageerror', (error) => report.errors.push(error.message))
try {
  // The explicit realtime comparison uses the production async preparation path.
  // Only the one rejected compile below is injected; API and assets stay real.
  await page.goto(new URL('/?product=typewriter-study&renderPipeline=realtime', base).href)
  const stage = page.locator('.wb-stage')
  await expect(stage).toHaveAttribute('data-scene-status', 'ready', { timeout: 180000 })
  await expect(page.locator('.wb-stage-status')).toHaveCount(0, { timeout: 60000 })
  await bridge(page, true)
  await page.evaluate(() => {
    const test = window.__demo,
      renderer = test.renderer,
      compile = renderer.compileAsync,
      render = renderer.render
    const probe = (window.__failureProbe = { draws: 0, rejected: 0, compile, render })
    renderer.render = function (...args) {
      probe.draws++
      return Reflect.apply(render, this, args)
    }
    renderer.compileAsync = function (...args) {
      if (probe.rejected++ === 0) return Promise.reject(Error('Injected preparation rejection'))
      return Reflect.apply(compile, this, args)
    }
    void test.store.retry()
  })
  await expect(stage).toHaveAttribute('data-scene-status', 'error', { timeout: 60000 })
  await expect(page.locator('.wb-stage-status')).toContainText('Injected preparation rejection')
  await page.waitForTimeout(500)
  const stopped = await page.evaluate(() => ({
    draws: window.__failureProbe.draws,
    available: window.__demo.store.available,
    sameCanvas: document.querySelector('canvas') === window.__demo.canvas,
    sameRenderer: window.__demo.scene.renderer.instance === window.__demo.renderer,
  }))
  // Real element visibility changes exercise the ordinary active watcher.
  await stage.evaluate((element) => (element.style.display = 'none'))
  await page.waitForTimeout(200)
  await stage.evaluate((element) => (element.style.display = ''))
  await page.waitForTimeout(700)
  const afterWake = await page.evaluate(() => ({
    draws: window.__failureProbe.draws,
    status: window.__demo.store.status,
    available: window.__demo.store.available,
  }))
  assert.equal(stopped.available, false)
  assert.equal(stopped.sameCanvas, true)
  assert.equal(stopped.sameRenderer, true)
  assert.equal(afterWake.draws, stopped.draws, 'Failed preparation must not restart rendering')
  assert.equal(afterWake.status, 'error')
  assert.equal(afterWake.available, false)
  await page.screenshot({ path: `${output}/stopped.png` })
  await page.getByRole('button', { name: '重新加载', exact: true }).click()
  await expect(stage).toHaveAttribute('data-scene-status', 'ready', { timeout: 180000 })
  await expect(page.locator('.wb-stage-status')).toHaveCount(0, { timeout: 60000 })
  const retried = await page.evaluate(() => ({
    draws: window.__failureProbe.draws,
    available: window.__demo.store.available,
    sameCanvas: document.querySelector('canvas') === window.__demo.canvas,
    sameRenderer: window.__demo.scene.renderer.instance === window.__demo.renderer,
    webgpu: window.__demo.renderer.backend.isWebGPUBackend,
    roots: window.__demo.scene.scene.value.children
      .filter((object) => object.userData.workbenchProduct)
      .map((object) => object.userData.workbenchProduct),
    canvases: document.querySelectorAll('canvas').length,
  }))
  assert.equal(retried.available, true)
  assert.equal(retried.sameCanvas, true)
  assert.equal(retried.sameRenderer, true)
  assert.equal(retried.webgpu, true)
  assert.equal(retried.canvases, 1)
  assert.deepEqual(retried.roots, ['typewriter-study'])
  assert.ok(retried.draws > afterWake.draws)
  assert.deepEqual(report.errors, [])
  report.evidence = { stopped, afterWake, retried }
  await page.screenshot({ path: `${output}/retried.png` })
  report.passed = true
} catch (error) {
  report.failure = String(error.stack ?? error)
  process.exitCode = 1
  await page.screenshot({ path: `${output}/failure.png` }).catch(() => {})
} finally {
  await page
    .evaluate(() => {
      if (!window.__failureProbe || !window.__demo) return
      window.__demo.renderer.compileAsync = window.__failureProbe.compile
      window.__demo.renderer.render = window.__failureProbe.render
    })
    .catch(() => {})
  await browser.close()
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2))
}
console.log(JSON.stringify(report, null, 2))
