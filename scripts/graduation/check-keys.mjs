/* global window, requestAnimationFrame, fetch */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge, viewport } from '../demo/browser-check.mjs'
import { localAuditOrigin } from '../reventon-performance/audit-origin.mjs'
import { json, readProduct } from './evidence-files.mjs'
const base = localAuditOrigin(process.env.CHECK_URL ?? 'http://127.0.0.1:5181')
const dir = 'artifacts/graduation/mechanics'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const errors = []
const cases = []
try {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
  })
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
  const products = ['typewriter-kimi-v1', 'piano-kimi-v1', 'reventon-workbench-v1']
  for (const [i, slug] of ['typewriter-study', 'piano-cfx', 'reventon'].entries()) {
    const res = await fetch(base + '/api/v1/products/' + slug)
    assert.ok(res.ok)
    const expected = await readProduct(products[i])
    const { presentation: p } = await res.json()
    for (const key of ['hotspots', 'guide']) {
      const titles = (items) =>
        items.map(({ id, name, title, description }) => [id, name, title, description])
      assert.deepEqual(titles(p[key]), titles(expected[key]), slug + ' ' + key)
    }
    console.log(slug, p.hotspots.length, p.guide.length)
  }
  await page.goto(base + '/?product=typewriter-study&renderPipeline=showcase', {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready', {
    timeout: 180000,
  })
  await expect(page.locator('canvas')).toHaveCount(1)
  await bridge(page, true)
  const links = await json('src/lib/workbench/typewriterStrokes.json')
  const render = await page.evaluate(() =>
    window.__demo.scene.renderer.instance.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2',
  )
  for (const layout of [0, 0.6, 1]) {
    await page.evaluate(
      (layout) => window.__demo.store.motion('seek', 'explore-layout', layout),
      layout,
    )
    await page.waitForTimeout(850)
    for (const [code, index] of [
      ['Digit1', 0],
      ['Digit6', 5],
      ['KeyM', 40],
      ['KeyA', 23],
      ['Space', null],
    ]) {
      const link = links[index]
      const ids = link ? [link.key, link.lever.id, link.bar.id] : [114]
      const monitor = [...ids, 115, 120, 155, 103, 104, 110, 111, 112, 113]
      await page.evaluate((ids) => {
        const root = window.__demo.scene.scene.value.children.find(
          (n) => n.userData.workbenchProduct,
        )
        const nodes = ids.map((i) => root.getObjectByName('part-' + String(i).padStart(3, '0')))
        const initial = nodes.map((n) => ({ p: n.position.clone(), q: n.quaternion.clone() }))
        const minY = [],
          angle = [],
          offset = []
        const state = (window.__keyTest = { stop: false, minY, angle, offset, frames: 0 })
        const sample = () => {
          state.frames++
          nodes.forEach((n, i) => {
            const { p, q } = initial[i]
            minY[i] = Math.min(minY[i] ?? 0, n.position.y - p.y)
            angle[i] = Math.max(
              angle[i] ?? 0,
              2 *
                Math.acos(
                  Math.min(1, Math.abs(n.quaternion.dot(q)) / (q.length() * n.quaternion.length())),
                ),
            )
            offset[i] = Math.max(offset[i] ?? 0, n.position.distanceTo(p))
          })
          if (!state.stop) requestAnimationFrame(sample)
        }
        state.restored = () =>
          nodes.every(
            (n, i) =>
              n.position.distanceTo(initial[i].p) < 1e-8 && n.quaternion.equals(initial[i].q),
          )
        requestAnimationFrame(sample)
      }, monitor)
      await page.keyboard.press(code)
      await page.waitForTimeout(500)
      const result = await page.evaluate(() => {
        const s = window.__keyTest
        s.stop = true
        return {
          minY: s.minY,
          angle: s.angle,
          offset: s.offset,
          frames: s.frames,
          restored: s.restored(),
        }
      })
      const label = code + ' / ' + layout
      console.log(
        label,
        'frames',
        result.frames,
        'key',
        result.minY[0],
        'hinges',
        result.angle.slice(1, ids.length),
        'restored',
        result.restored,
      )
      assert.ok(result.frames > 1 && result.restored, label + ' restored')
      if (layout < 1) {
        assert.ok(result.minY[0] < -1e-5, label + ' cap')
        if (link)
          assert.ok(result.angle[1] > 1e-5 && result.angle[2] > 1e-5, label + ' lever and bar')
      }
      const from = layout < 1 ? ids.length : 0
      assert.ok(
        result.offset.slice(from).every((d) => d < 1e-8) &&
          result.angle.slice(from).every((a) => a < 1e-6),
        label + ' static',
      )
      cases.push({ code, layout, monitor, ...result })
    }
  }
  assert.deepEqual(errors, [])
  await mkdir(dir, { recursive: true })
  await writeFile(
    dir + '/keyboard.json',
    JSON.stringify({ render, browser: browser.version(), cases }, null, 2),
  )
  console.log(render, 'real keyboard and API checks passed', cases.length)
} finally {
  await browser.close()
}
