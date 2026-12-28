/* global window, requestAnimationFrame, fetch */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge, viewport } from '../demo/browser-check.mjs'
import { localAuditOrigin } from '../reventon-performance/audit-origin.mjs'
import { actionLedger } from './action-geometry.mjs'
import { readProduct } from './evidence-files.mjs'
const base = localAuditOrigin(process.env.CHECK_URL ?? 'http://127.0.0.1:5181')
const dir = 'artifacts/graduation/mechanics/front-strike'
const mode = process.env.GRADUATION_BACKEND === 'webgl' ? 'webgl' : 'showcase'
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
  await page.goto(base + '/?product=typewriter-study&renderPipeline=' + mode, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready', {
    timeout: 180000,
  })
  await expect(page.locator('canvas')).toHaveCount(1)
  await bridge(page, true)
  const { rows: links } = await actionLedger(await readProduct('typewriter-kimi-v1'))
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
      ['Backspace', null],
      ['Enter', null],
      ['Button', 23],
    ]) {
      await page.evaluate(() => window.document.activeElement?.blur())
      const link = links[index]
      const ids = link
        ? [link.key, link.lever.id, link.bar.id, link.link]
        : [code === 'Enter' ? 109 : code === 'Space' ? 114 : 56]
      const monitor = [
        ...ids,
        112,
        113,
        115,
        120,
        155,
        513,
        514,
        495,
        496,
        497,
        498,
        501,
        504,
        510,
        511,
        512,
        110,
        111,
        95,
        107,
        108,
        499,
        500,
        502,
        503,
        505,
        506,
        507,
        508,
        509,
        103,
        104,
        105,
        106,
      ]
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
        state.delta = () =>
          nodes.map((n, i) => [
            ...n.position.clone().sub(initial[i].p).toArray(),
            n.quaternion.angleTo(initial[i].q),
          ])
        requestAnimationFrame(sample)
      }, monitor)
      if (code === 'Button')
        await page.getByRole('button', { name: '击发 A 键', exact: true }).click()
      else await page.keyboard.press(code)
      await page.waitForTimeout(850)
      const result = await page.evaluate(() => {
        const s = window.__keyTest
        s.stop = true
        return {
          minY: s.minY,
          angle: s.angle,
          offset: s.offset,
          frames: s.frames,
          delta: s.delta(),
        }
      })
      const label = code + ' / ' + layout
      assert.ok(result.frames > 1, label + ' frames')
      const escape = code === 'Enter'
      const dx = layout !== 0 ? 0 : escape ? 0.34 : code === 'Backspace' ? 0.085 : -0.085
      const pos = ids.length
      console.log(
        label,
        result.frames,
        'frames, dx',
        result.delta.at(-4)[0],
        'peak',
        result.angle[link ? 2 : 0],
      )
      const advance = layout === 0 && !!link
      for (const [i, delta] of result.delta.entries()) {
        const id = monitor[i]
        const moves = id === 95 || (id >= 103 && id <= 109) || id === 502 || id === 509
        const turns = escape && layout === 0 && id >= 104 && id <= 106
        const step = ((Math.abs(dx) / 0.085) * 2 * Math.PI) / 16
        let angle = 0
        if (turns) angle = Math.PI / 9
        if (id === 110 || id === 111) angle = advance ? 0.054 / 0.65 : 0
        if (id === 503 || (id === 505 && dx < 0)) angle = step
        if (id === 507) angle = Math.abs(dx) / 0.332
        const travel = moves ? dx : id === 499 || id === 500 ? dx / 2 : 0
        const expected = [travel, 0, 0, angle]
        assert.ok(
          delta.every((x, j) => Math.abs(x - expected[j]) < 1e-6),
          label + ' final ' + id + ' ' + delta.join(','),
        )
      }
      if (layout < 1 && !escape) {
        assert.ok(result.minY[0] < -1e-5, label + ' cap')
        if (link) {
          assert.ok(
            result.angle[1] > 1e-5 && result.angle[2] > 0.01 && result.offset[3] > 1e-5,
            label + ' drive',
          )
          assert.ok(
            [pos, pos + 1].every((i) => result.offset[i] > 0.01),
            label + ' ribbon',
          )
        }
      }
      if (escape && layout === 0) assert.ok(result.angle[0] > 0.01, 'lever')
      const first = layout === 1 || (escape && layout > 0) ? 0 : link ? pos + 2 : pos
      const last = layout ? monitor.length : monitor.indexOf(110)
      assert.ok(
        result.offset.slice(first, last).every((x) => x < 1e-8) &&
          result.angle.slice(first, last).every((x) => x < 1e-6),
        label + ' fixed',
      )
      cases.push({ code, layout, monitor, ...result })
    }
  }
  assert.deepEqual(errors, [])
  await mkdir(dir, { recursive: true })
  await writeFile(
    dir + '/keyboard-' + render + '.json',
    JSON.stringify({ render, browser: browser.version(), cases }, null, 2),
  )
  console.log(render, 'real keyboard and API checks passed', cases.length)
} finally {
  await browser.close()
}
