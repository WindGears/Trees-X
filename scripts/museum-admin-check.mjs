/* global URL, URLSearchParams, fetch, structuredClone, performance */
import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { readDemoConfig } from './demo/config.mjs'
import { bridge } from './demo/browser-check.mjs'

const base = process.env.CHECK_URL ?? 'http://127.0.0.1:5183'
const origin = new URL(base)
if (origin.hostname !== '127.0.0.1' || origin.port === '5181')
  throw Error('Use isolated preview origin.')
const backend = 'http://127.0.0.1:8091'
const output = 'artifacts/museum/admin'
const config = readDemoConfig()
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
})
await context.route('**/api/**', async (route) => {
  const url = new URL(route.request().url())
  await route.fulfill({ response: await route.fetch({ url: backend + url.pathname + url.search }) })
})
const page = await context.newPage()
page.setDefaultTimeout(20000)
const report = {
  passed: false,
  database: 'trees_x_restore_test',
  errors: [],
  checks: [],
  sizes: [],
  restored: false,
}
page.on('pageerror', (error) => report.errors.push(error.message))
const button = (name) => page.getByRole('button', { name, exact: true })
const tab = (name) =>
  page
    .getByRole('navigation', { name: '商品编辑分区' })
    .getByRole('button', { name, exact: true })
    .click()
const shot = (name) => page.screenshot({ path: `${output}/${name}.png` })
const slug = 'typewriter-study'
let original,
  changed = false
async function api(path, method = 'GET', body) {
  return page.evaluate(
    async ({ path, method, body }) => {
      const headers = { Accept: 'application/json' }
      if (method !== 'GET') {
        const csrf = await (await fetch('/api/v1/admin/session/csrf')).json()
        headers[csrf.headerName] = csrf.token
        headers['Content-Type'] = 'application/json'
      }
      const response = await fetch(path, {
        method,
        headers,
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
      return {
        status: response.status,
        data: response.status === 204 ? null : await response.json(),
      }
    },
    { path, method, body },
  )
}
async function detail() {
  const result = await api(`/api/v1/admin/products/${slug}`)
  expect(result.status).toBe(200)
  return result.data
}
async function authenticate() {
  const status = await page.evaluate(
    async ({ username, password }) => {
      const csrf = await (await fetch('/api/v1/admin/session/csrf')).json()
      const response = await fetch('/api/v1/admin/session/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          [csrf.headerName]: csrf.token,
        },
        body: new URLSearchParams({ username, password }).toString(),
      })
      return response.status
    },
    {
      username: config.env.TREES_ADMIN_USERNAME ?? 'admin',
      password: config.env.TREES_ADMIN_PASSWORD ?? '123456',
    },
  )
  expect(status).toBe(200)
}
async function ready() {
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready', {
    timeout: 180000,
  })
  await expect(page.locator('canvas')).toHaveCount(1)
  await bridge(page, true)
  expect(await page.evaluate(() => window.__demo.renderer.backend.isWebGPUBackend)).toBe(true)
  // Existing deferred enhancement compilation may block the page event queue.
  // Wait for the real cover handoff; this is correctness, not a latency target.
  await expect(page.locator('.wb-stage-status')).toHaveCount(0, { timeout: 60000 })
  await page.waitForTimeout(300)
}
try {
  await page.goto(`${base}/admin`)
  await page
    .getByLabel('管理员账号', { exact: true })
    .fill(config.env.TREES_ADMIN_USERNAME ?? 'admin')
  await page.getByLabel('密码', { exact: true }).fill(config.env.TREES_ADMIN_PASSWORD ?? '123456')
  await shot('login-1440')
  await button('登录管理端').click()
  await expect(button('退出登录')).toBeVisible()
  await button('商品与展示配置').click()
  original = await detail()
  await writeFile(`${output}/baseline.json`, JSON.stringify(original, null, 2))
  await shot('list-1440')
  await button('编辑' + original.item.name).click()
  for (const [width, height] of [
    [1280, 720],
    [1440, 1000],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(400)
    await expect(button('保存修改')).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await shot(`editor-${width}`)
    await tab('部件热点')
    await shot(`hotspots-${width}`)
    await tab('基本信息')
    report.sizes.push({ width, height, horizontalOverflow: false })
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  const description = original.item.description + '（隔离库界面验收，完成后恢复。）'
  await page.getByLabel('商品介绍', { exact: true }).fill(description)
  await expect(page.locator('.ad-directory-preview')).toContainText(description)
  await button('返回商品列表').click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await shot('unsaved-confirm')
  await dialog.getByRole('button', { name: '保留编辑' }).click()
  await expect(button('返回商品列表')).toBeFocused()
  await expect(page.getByLabel('商品介绍', { exact: true })).toHaveValue(description)
  await tab('高级配置')
  const json = page.getByLabel('完整展示配置 JSON', { exact: true })
  await json.fill('{ invalid')
  await tab('基本信息')
  await expect(dialog).toContainText('放弃未应用的 JSON')
  await dialog.getByRole('button', { name: '保留编辑' }).click()
  await expect(json).toHaveValue('{ invalid')
  await tab('基本信息')
  await dialog.getByRole('button', { name: '放弃 JSON 并切换' }).click()
  await expect(page.getByLabel('商品介绍', { exact: true })).toBeVisible()
  await expect(page.getByLabel('商品介绍', { exact: true })).toHaveValue(description)
  expect(await detail()).toEqual(original)
  report.checks.push(
    'Cancelled navigation and advanced JSON discard preserve the form draft; no database write.',
  )
  await button('预览当前配置').click()
  await ready()
  for (const [width, height] of [
    [1280, 720],
    [1440, 1000],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(700)
    await expect(button('使用此取景并返回')).toBeInViewport()
    await expect(page.locator('.wb-feature-tools')).toBeInViewport({ ratio: 1 })
    await shot(`preview-${width}`)
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.waitForTimeout(1500)
  const exitStarted = performance.now()
  await button('返回编辑').click({ timeout: 60000 })
  await expect(page.locator('canvas')).toHaveCount(0)
  report.previewExitMs = performance.now() - exitStarted
  await expect(page.getByLabel('商品介绍', { exact: true })).toHaveValue(description)
  expect(await detail()).toEqual(original)
  await tab('镜头')
  await button('为默认取景采集镜头').click()
  await ready()
  const before = await page.evaluate(() =>
    window.__demo.scene.camera.activeCamera.value.position.toArray(),
  )
  const bounds = await page.locator('canvas').boundingBox()
  await page.mouse.move(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.55)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(bounds.x + bounds.width * 0.5 + 45, bounds.y + bounds.height * 0.55 + 15, {
    steps: 8,
  })
  await page.mouse.up({ button: 'right' })
  const position = await page.evaluate(() =>
    window.__demo.scene.camera.activeCamera.value.position.toArray(),
  )
  expect(position).not.toEqual(before)
  await button('使用此取景并返回').click()
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(button('为默认取景采集镜头')).toBeFocused()
  await shot('capture-return')
  await tab('高级配置')
  const captured = JSON.parse(await json.inputValue())
  captured.camera.position.forEach((value, index) =>
    expect(Math.abs(value - position[index])).toBeLessThan(0.00001),
  )
  expect(captured.views.find((view) => view.id === 'perspective').position).toEqual(
    captured.camera.position,
  )
  const expected = structuredClone(original.presentation)
  expected.camera.position = captured.camera.position
  expected.camera.target = captured.camera.target
  Object.assign(
    expected.views.find((view) => view.id === 'perspective'),
    { position: captured.camera.position, target: captured.camera.target },
  )
  const canonical = (value) =>
    JSON.parse(JSON.stringify(value, (_key, item) => (item === null ? undefined : item)))
  expect(canonical(captured)).toEqual(canonical(expected))
  expect(await detail()).toEqual(original)
  report.checks.push(
    'WebGPU preview exits without a write; actual camera capture preserves all other configuration and focuses the destination.',
  )
  changed = true
  await button('保存修改').click()
  await expect(page.getByRole('status').filter({ hasText: /^已保存。/ })).toBeVisible()
  const saved = await detail()
  expect(saved.item.description).toBe(description)
  saved.presentation.camera.position.forEach((value, index) =>
    expect(Math.abs(value - position[index])).toBeLessThan(0.00001),
  )
  report.checks.push('Saved draft and camera read back from the isolated MySQL-backed API.')
  const visitor = await context.newPage()
  visitor.on('pageerror', (error) => report.errors.push(error.message))
  await visitor.goto(`${base}/?product=${slug}`)
  await expect(visitor.locator('.wb-stage')).toHaveAttribute('data-scene-status', 'ready', {
    timeout: 180000,
  })
  await bridge(visitor, true)
  const actualSaved = await visitor.evaluate(() =>
    window.__demo.scene.camera.activeCamera.value.position.toArray(),
  )
  actualSaved.forEach((value, index) =>
    expect(Math.abs(value - position[index])).toBeLessThan(0.0001),
  )
  await visitor.screenshot({ path: `${output}/visitor-saved-camera.png` })
  await visitor.close()
  report.checks.push('New real WebGPU visitor reads the saved camera from the isolated backend.')
  await tab('基本信息')
  const unsaved = description + '会话保留测试。'
  await page.getByLabel('商品介绍', { exact: true }).fill(unsaved)
  expect((await api('/api/v1/admin/session/logout', 'POST')).status).toBe(200)
  await button('预览当前配置').click()
  await expect(page.getByLabel('管理员账号', { exact: true })).toBeVisible()
  await page
    .getByLabel('管理员账号', { exact: true })
    .fill(config.env.TREES_ADMIN_USERNAME ?? 'admin')
  await page.getByLabel('密码', { exact: true }).fill(config.env.TREES_ADMIN_PASSWORD ?? '123456')
  await button('登录管理端').click()
  await tab('基本信息')
  await expect(page.getByLabel('商品介绍', { exact: true })).toHaveValue(unsaved)
  report.checks.push(
    'Expired session returns to login and retains the editor after reauthentication.',
  )
  expect(report.errors).toEqual([])
  report.passed = true
} catch (error) {
  report.failure = error.stack
  await shot('failure').catch(() => {})
  process.exitCode = 1
} finally {
  if (changed && original) {
    try {
      await authenticate()
      const current = await detail()
      const restored = await api(`/api/v1/admin/products/${slug}`, 'PUT', {
        ...original.item,
        revision: current.item.revision,
        presentation: original.presentation,
      })
      expect(restored.status).toBe(200)
      report.restored = true
    } catch (error) {
      report.restoreError = error.message
      process.exitCode = 1
    }
  }
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
  console.log(JSON.stringify(report, null, 2))
}
