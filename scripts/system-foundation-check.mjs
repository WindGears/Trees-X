/* global fetch, URL */
import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { readDemoConfig } from './demo/config.mjs'
import { setInterval, clearInterval } from 'node:timers'
import { bridge } from './demo/browser-check.mjs'
const config = readDemoConfig()
const base = process.env.CHECK_URL ?? 'http://127.0.0.1:5184'
if (new URL(base).port !== '5184') throw Error('Use isolated 5184 → 8091 production preview.')
const directCar = process.env.SYSTEM_START === 'car'
const handoffOnly = process.env.SYSTEM_HANDOFF_ONLY === '1'
const output = directCar
  ? 'artifacts/system-integration/browser-car-direct'
  : handoffOnly
    ? 'artifacts/system-integration/browser-handoff'
    : 'artifacts/system-integration/browser'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
})
const page = await context.newPage()
page.setDefaultTimeout(30000)
const report = { passed: false, errors: [], events: [], eventResponses: [], shots: [], checks: [] }
report.mode = directCar
  ? 'direct-car-diagnostic'
  : handoffOnly
    ? 'mid-pose-handoff-diagnostic'
    : 'sequential-exhibits'
const pending = new Set()
report.loadingSnapshots = []
let sampling = false
const sampler = setInterval(() => {
  if (sampling || page.isClosed()) return
  sampling = true
  void page
    .evaluate(() => {
      const seen = new Set(),
        lighting = []
      const visit = (vnode) => {
        if (!vnode || typeof vnode !== 'object' || seen.has(vnode)) return
        seen.add(vnode)
        const current = vnode.component
        if (current) {
          const owner = current.exposed?.realLighting
          if (owner?.snapshot) lighting.push(owner.snapshot())
          visit(current.subTree)
        }
        if (Array.isArray(vnode.children)) vnode.children.forEach(visit)
        visit(vnode.suspense?.activeBranch)
      }
      visit(document.querySelector('#app')?._vnode)
      return {
        at: Date.now(),
        slug: window.__demo?.store.slug,
        phase: window.__demo?.store.loadPhase,
        status: window.__demo?.store.status,
        roots: window.__demo?.scene.scene.value.children
          .filter((child) => child.userData.workbenchProduct)
          .map((child) => child.userData.workbenchProduct),
        lighting: lighting.map((value) => ({
          phase: value.phase,
          active: value.active,
          slug: value.slug,
          frames: value.frames,
          preparation: value.preparation,
          keyShadow: value.keyShadow,
          indirectLighting: value.indirectLighting,
          showroom: value.showroom,
        })),
      }
    })
    .then(async (value) => {
      report.loadingSnapshots.push(value)
      await writeFile(
        `${output}/live-snapshot.json`,
        JSON.stringify({ ...value, pendingRequests: [...pending] }, null, 2),
      )
    })
    .catch(() => {})
    .finally(() => {
      sampling = false
    })
}, 10000)
page.on('request', (request) => pending.add(request.url()))
page.on('requestfinished', (request) => pending.delete(request.url()))
page.on('requestfailed', (request) => pending.delete(request.url()))
context.on('page', (target) => target.on('pageerror', (error) => report.errors.push(error.message)))
page.on('pageerror', (error) => report.errors.push(error.message))
page.on('response', async (response) => {
  if (new URL(response.url()).pathname === '/api/v1/explorations') {
    report.events.push(response.status())
    report.eventResponses.push({
      status: response.status(),
      body: await response.text().catch((error) => String(error)),
    })
  }
})
const button = (name, target = page) => target.getByRole('button', { name, exact: true })
async function shot(name) {
  await page.screenshot({ path: `${output}/${name}.png`, timeout: 90000 })
  report.shots.push(name)
}
async function ready(slug, remember = false) {
  await expect(page.locator('.workbench')).toHaveAttribute('data-slug', slug)
  await expect(page.locator('.wb-stage')).toHaveAttribute('data-scene-status', 'ready', {
    timeout: 180000,
  })
  await expect(page.locator('.wb-stage-status')).toHaveCount(0, { timeout: 60000 })
  await bridge(page, remember)
  const identity = await page.evaluate(() => ({
    backend: window.__demo.scene.renderer.instance.backend.isWebGPUBackend,
    same: window.__demo.renderer === window.__demo.scene.renderer.instance,
    roots: window.__demo.scene.scene.value.children
      .filter((child) => child.userData.workbenchProduct)
      .map((child) => child.userData.workbenchProduct),
  }))
  expect(identity).toEqual({ backend: true, same: true, roots: [slug] })
  await expect(page.locator('canvas')).toHaveCount(1)
}
async function seek(index, percent, actionId) {
  await page
    .getByRole('slider')
    .nth(index)
    .evaluate((input, percent) => {
      input.value = String(percent)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }, percent)
  await expect
    .poll(() => page.evaluate((id) => window.__demo.motion.states.value[id]?.progress, actionId))
    .toBeCloseTo(percent / 100, 3)
}
async function select(name) {
  await button('切换展品').click()
  await page.locator('.museum-switch-results').getByRole('button').filter({ hasText: name }).click()
}
try {
  if (!directCar) {
    await page.goto(base)
    await expect(page.locator('.museum-brand')).toContainText('三维商品展示与交互系统')
    await expect(page.getByRole('link', { name: '管理后台', exact: true })).toHaveAttribute(
      'href',
      '/admin',
    )
    await expect(page.locator('canvas')).toHaveCount(0)
    await expect(page.getByLabel('展品数据')).toContainText('572 个独立语义部件')
    for (const [width, height] of [
      [1280, 720],
      [1440, 1000],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      await shot(`cover-${width}`)
    }
    await page.setViewportSize({ width: 1440, height: 1000 })
    await button('开始互动').click()
    await expect(page.getByRole('list', { name: '加载阶段' })).toBeVisible()
    await ready('typewriter-study', true)
    await seek(0, 37.4, 'explore-layout')
    await expect(page.getByRole('slider').first()).toHaveAttribute('aria-valuetext', '37.4%')
    await expect(page.locator('.museum-action-status')).toHaveText('自由观察')
    await expect(page.locator('.museum-playback')).toHaveClass(/is-idle/)
    await shot('typewriter-37-percent')
    if (!handoffOnly) {
      await seek(0, 0, 'explore-layout')
      const point = await page.evaluate(() => {
        const canvas = document.querySelector('canvas'),
          bounds = canvas.getBoundingClientRect()
        for (const y of [0.3, 0.4, 0.55]) {
          const point = { x: bounds.x + bounds.width * 0.9, y: bounds.y + bounds.height * y }
          if (document.elementFromPoint(point.x, point.y) === canvas) return point
        }
        throw Error('No unobstructed canvas input point')
      })
      await button('平铺').click()
      await page.mouse.move(point.x, point.y)
      await page.mouse.down()
      await page.mouse.move(point.x + 40, point.y + 8, { steps: 4 })
      await page.mouse.up()
      await expect(page.locator('.museum-action-status')).toContainText('播放中')
      const current = () => page.evaluate(() => window.__demo.motion.states.value['explore-layout'])
      const afterDrag = await current()
      expect(afterDrag.playing).toBe(true)
      await expect.poll(async () => (await current()).progress).toBeGreaterThan(afterDrag.progress)
      await page.locator('.museum-playback').click()
      const held = await current()
      expect(held.paused).toBe(true)
      await page.waitForTimeout(250)
      expect((await current()).progress).toBe(held.progress)
      await shot('typewriter-explicit-pause')
    }
    report.checks.push(
      handoffOnly
        ? 'Default route, real facts and 37.4% seek; camera takeover deliberately excluded from handoff diagnostic.'
        : 'Default route, database-driven facts, 37.4% seek and continued playback through a drag until explicit pause.',
    )
    await select('三角钢琴')
    await ready('piano-cfx')
    await seek(0, 44.4, 'sound-path')
    await shot('piano-continuous')
    await select('Reventón')
  } else await page.goto(`${base}/?product=reventon`)
  await ready('reventon', directCar)
  await expect(page.getByRole('slider')).toHaveCount(2)
  const product = await (await page.request.get(`${base}/api/v1/products/reventon`)).json()
  const motions = product.presentation.actions.filter((action) => action.kind === 'progress')
  report.carMotions = motions.map((action) => action.id)
  await seek(0, 65, motions[0].id)
  await seek(1, 43, motions[1].id)
  expect(
    await page.evaluate((id) => window.__demo.motion.states.value[id].progress, motions[0].id),
  ).toBeCloseTo(0.65, 3)
  for (const [width, height] of [
    [1280, 720],
    [1440, 1000],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(700)
    await expect(page.locator('.museum-control-panel')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.museum-tools')).toBeInViewport({ ratio: 1 })
    const controls = await page
      .locator('.museum-control-panel, .museum-tools, .museum-paint-bar')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const { left, top, right, bottom } = node.getBoundingClientRect()
          return { name: node.className, left, top, right, bottom }
        }),
      )
    for (const [index, a] of controls.entries()) {
      for (const b of controls.slice(index + 1)) {
        const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        expect(overlap, `${width}×${height} ${a.name} overlaps ${b.name}`).toBe(false)
      }
    }
    await shot(`car-two-channels-${width}`)
  }
  report.checks.push(
    directCar
      ? 'Car independent door/separation ranges on the same actual WebGPU renderer; piano was not run in direct-car mode.'
      : 'Piano intermediate chapter and car independent door/separation ranges on the same actual renderer.',
  )
  const admin = await context.newPage()
  await admin.goto(`${base}/admin`)
  await admin
    .getByLabel('管理员账号', { exact: true })
    .fill(config.env.TREES_ADMIN_USERNAME ?? 'admin')
  await admin.getByLabel('密码', { exact: true }).fill(config.env.TREES_ADMIN_PASSWORD ?? '123456')
  await button('登录管理端', admin).click()
  await expect(admin.getByRole('heading', { name: '展品概览', exact: true })).toBeVisible()
  await expect(admin.locator('.ad-overview-metrics')).toBeVisible()
  await expect.poll(() => report.events.length).toBeGreaterThanOrEqual(directCar ? 1 : 3)
  expect(report.events.every((status) => status === 204)).toBe(true)
  const overview = await admin.evaluate(async () => {
    const response = await fetch('/api/v1/admin/overview')
    if (!response.ok) throw Error('Overview unavailable')
    return response.json()
  })
  expect(overview.totals.views).toBeGreaterThanOrEqual(3)
  expect(overview.totals.structures).toBeGreaterThan(0)
  report.overview = overview
  await admin.screenshot({ path: `${output}/admin-overview.png` })
  await button('商品与展示配置', admin).click()
  await button('编辑机械打字机', admin).click()
  await expect(admin.getByRole('region', { name: '配置与资产体检' })).toBeVisible()
  await expect(admin.locator('.ad-health-checks details')).toHaveCount(6)
  await expect(admin.locator('.ad-health-checks [data-status="ready"]')).toHaveCount(6)
  await admin.screenshot({ path: `${output}/admin-health.png`, fullPage: true })
  report.checks.push(
    'Real anonymous counts persist through the same-origin API; authenticated overview and six saved-asset checks read real MySQL/files.',
  )
  await admin.close()
  expect(report.errors).toEqual([])
  report.passed = true
} catch (error) {
  report.failure = error.stack
  report.pendingRequests = [...pending]
  report.sceneFailure = await page
    .evaluate(() => ({
      phase: window.__demo?.store.loadPhase,
      status: window.__demo?.store.status,
      message: document.querySelector('.wb-stage-status')?.textContent,
      backend: document.querySelector('.wb-stage')?.getAttribute('data-render-backend'),
    }))
    .catch(() => null)
  await page.screenshot({ path: `${output}/failure.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  clearInterval(sampler)
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
  console.log(JSON.stringify(report, null, 2))
}
