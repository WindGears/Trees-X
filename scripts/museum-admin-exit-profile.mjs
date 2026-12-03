/* global performance, PerformanceObserver, MutationObserver, window, document */
import { chromium, expect } from '@playwright/test'
import { writeFile, mkdir } from 'node:fs/promises'
import { readDemoConfig } from './demo/config.mjs'
const config = readDemoConfig()
const output = 'artifacts/museum/admin/exit-profile'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const report = { passed: false, errors: [] }
page.on('pageerror', (error) => report.errors.push(error.message))
try {
  // Read-only against the existing local service: no save, mutation or test data.
  await page.goto(`${process.env.CHECK_URL ?? 'http://127.0.0.1:5183'}/admin`)
  await page
    .getByLabel('管理员账号', { exact: true })
    .fill(config.env.TREES_ADMIN_USERNAME ?? 'admin')
  await page.getByLabel('密码', { exact: true }).fill(config.env.TREES_ADMIN_PASSWORD ?? '123456')
  await page.getByRole('button', { name: '登录管理端', exact: true }).click()
  await page.getByRole('button', { name: '商品与展示配置', exact: true }).click()
  await page.getByRole('button', { name: '编辑机械打字机', exact: true }).click()
  await page.getByRole('button', { name: '预览当前配置', exact: true }).click()
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready', {
    timeout: 180000,
  })
  for (const [width, height] of [
    [1280, 720],
    [1440, 1000],
    [1920, 1080],
    [1440, 1000],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(700)
  }
  await page.waitForTimeout(1500)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.start')
  await page.evaluate(() => {
    window.__exitProfile = { start: performance.now(), events: [], longTasks: [] }
    for (const type of ['pointerdown', 'pointerup', 'click'])
      document.addEventListener(
        type,
        () => window.__exitProfile.events.push({ type, at: performance.now() }),
        { once: true, capture: true },
      )
    new PerformanceObserver((list) => {
      for (const item of list.getEntries())
        window.__exitProfile.longTasks.push({ start: item.startTime, duration: item.duration })
    }).observe({ entryTypes: ['longtask'] })
    const observer = new MutationObserver(() => {
      if (!document.querySelector('canvas')) {
        window.__exitProfile.domRemoved = performance.now()
        observer.disconnect()
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
  const started = performance.now()
  await page.getByRole('button', { name: '返回编辑', exact: true }).click({ timeout: 90000 })
  await expect(page.locator('canvas')).toHaveCount(0)
  report.wallMs = performance.now() - started
  report.events = await page.evaluate(() => window.__exitProfile)
  const { profile } = await cdp.send('Profiler.stop')
  await writeFile(`${output}/exit.cpuprofile`, JSON.stringify(profile))
  const times = new Map()
  profile.samples?.forEach((id, index) =>
    times.set(id, (times.get(id) ?? 0) + (profile.timeDeltas?.[index] ?? 0)),
  )
  report.topFrames = profile.nodes
    .map((node) => ({
      function: node.callFrame.functionName,
      url: node.callFrame.url,
      line: node.callFrame.lineNumber,
      ms: (times.get(node.id) ?? 0) / 1000,
    }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 25)
  report.passed = true
} catch (error) {
  report.failure = error.stack
  process.exitCode = 1
} finally {
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
  console.log(JSON.stringify(report, null, 2))
}
