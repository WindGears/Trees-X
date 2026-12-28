/* global window,document */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { base, readOnly, label, backend, pipeline } from './local-run.mjs'
import { bridge, viewport, inputPoint } from '../demo/browser-check.mjs'
const output = 'artifacts/graduation/acceptance/' + backend + '-input'
await mkdir(output, { recursive: true })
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
const report = {
  passed: false,
  edge: browser.version(),
  base,
  backend: label,
  errors: [],
  products: [],
}
page.on('pageerror', (e) => report.errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') report.errors.push(m.text().slice(0, 250))
})
const button = (parent, name) => parent.getByRole('button', { name, exact: true })
const dock = page.locator('.museum-dock')
const tools = page.locator('.museum-tools')
const detail = page.locator('.museum-inspector')
const play = dock.locator('.museum-playback')
const tasks = [
  ['typewriter-study', [['explore-layout', '平铺', '整机']]],
  ['piano-cfx', [['sound-path', '全部平铺', '整机']]],
  [
    'reventon',
    [
      ['open-doors', '打开双门', '关闭双门'],
      ['explore-parts', '展开整车拆解', '合拢整车'],
    ],
  ],
]
const state = (id) =>
  page.evaluate((id) => {
    const { motion, store, scene } = window.__demo
    const s = motion.states.value[id]
    if (!s) throw Error('Missing live motion ' + id)
    return {
      playing: s.playing,
      paused: s.paused,
      progress: s.progress,
      target: s.target,
      part: store.selectedPart,
      eye: scene.camera.activeCamera.value.position.toArray(),
    }
  }, id)
async function until(id, what, from = 0) {
  await page.waitForFunction(
    ({ id, what, from }) => {
      const s = window.__demo.motion.states.value[id]
      if (!s) return false
      if (what === 'forward') return s.playing && s.progress > from + 0.01
      if (what === 'reverse') return s.playing && s.target === 0 && s.progress < from - 0.001
      if (what === 'home') return !s.playing && s.progress === 0
      return false
    },
    { id, what, from },
    { timeout: 18000 },
  )
  return state(id)
}
async function pickModel(slug) {
  const tip = page.locator('.wb-hover-tip')
  const viewport = await page.locator('canvas').boundingBox()
  for (const [fx, fy] of [
    ...(slug === 'reventon'
      ? [
          [0.555, 0.59],
          [0.59, 0.56],
          [0.62, 0.57],
          [0.405, 0.56],
        ]
      : []),
    [0.5, 0.5],
    [0.47, 0.53],
    [0.56, 0.6],
    [0.4, 0.58],
    [0.61, 0.55],
    [0.45, 0.45],
    [0.54, 0.47],
    [0.6, 0.44],
    [0.35, 0.54],
    [0.65, 0.46],
  ]) {
    const p = {
      x: Math.round(viewport.x + fx * viewport.width),
      y: Math.round(viewport.y + fy * viewport.height),
    }
    if (
      !(await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y) === document.querySelector('canvas'),
        p,
      ))
    )
      continue
    await page.mouse.move(p.x, p.y)
    await page.waitForTimeout(200)
    if (!(await tip.isVisible())) continue
    const part = await tip.innerText()
    const match = await page.evaluate(
      (name) => window.__demo.store.presentation.hotspots.find((h) => h.name === name),
      part,
    )
    if (!match || match.id === 'part-000' || match.id === 'body') continue
    await page.mouse.click(p.x, p.y)
    await expect(detail.getByRole('heading', { name: part, exact: true })).toBeVisible()
    await expect(detail).toContainText(match.description)
    await expect.poll(() => page.evaluate(() => window.__demo.store.selectedPart)).toBe(match.id)
    await page.waitForTimeout(880)
    await page.screenshot({ path: output + '/' + slug + '-pick.png' })
    await button(detail, '回到本段').click()
    await expect(detail).toBeHidden()
    await page.waitForTimeout(850)
    return { ...p, id: match.id, name: match.name, node: match.node }
  }
  throw Error('No selectable geometry picked on ' + slug)
}
async function exercise([id, start, reverse]) {
  const point = await inputPoint(page)
  await button(dock, start).click()
  const before = await until(id, 'forward')
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  await page.mouse.move(point.x + 67, point.y + 18, { steps: id === 'open-doors' ? 3 : 6 })
  await page.mouse.up()
  const orbit = await state(id)
  await page.mouse.wheel(0, -140)
  await page.waitForTimeout(130)
  const zoom = await state(id)
  assert.ok(
    orbit.playing && zoom.playing && zoom.progress > before.progress,
    id + ' interrupted by input',
  )
  assert.notDeepEqual(orbit.eye, before.eye)
  assert.notDeepEqual(zoom.eye, orbit.eye)
  if (id === 'open-doors') {
    // The two-second hinge can finish during a slow UI round trip.
    // Prove uninterrupted completion, then pause a fresh opening.
    await page.waitForFunction(
      (id) => {
        const s = window.__demo.motion.states.value[id]
        return !s.playing && !s.paused && s.progress === 1
      },
      id,
      { timeout: 15000 },
    )
    await button(dock, reverse).click()
    await until(id, 'home')
    await button(dock, start).click()
    await until(id, 'forward')
  }
  await play.click()
  const pause = await state(id)
  assert.ok(pause.paused && !pause.playing, id + ' explicit pause')
  await page.mouse.move(point.x, point.y)
  await page.mouse.wheel(0, 95)
  await page.waitForTimeout(340)
  const held = await state(id)
  assert.ok(Math.abs(held.progress - pause.progress) < 1e-6, id + ' hold')
  await play.click()
  const resumed = await until(id, 'forward', pause.progress)
  await button(dock, reverse).click()
  const backwards = await until(id, 'reverse', resumed.progress)
  const home = await until(id, 'home')
  console.log(
    id,
    before.progress,
    zoom.progress,
    pause.progress,
    resumed.progress,
    backwards.progress,
    home.progress,
  )
  return { id, before, orbit, zoom, pause, held, resumed, backwards, home }
}
async function checkSelection(slug, channels) {
  const item =
    slug === 'reventon' ? 'wheel_1_1' : slug === 'piano-cfx' ? 'piano-part-435' : 'part-097'
  const part = await page.evaluate(
    (id) => window.__demo.store.presentation.hotspots.find((h) => h.id === id),
    item,
  )
  const [id, go] = channels.at(-1)
  const search = async () => {
    await button(tools, '部件').click()
    await detail.getByLabel('查找部件', { exact: true }).fill(part.name)
  }
  if (slug === 'reventon') await search()
  await button(dock, go).click()
  const first = await until(id, 'forward')
  if (slug === 'reventon') {
    await button(dock, channels[0][1]).click()
    await until(channels[0][0], 'forward')
  }
  if (slug !== 'reventon') await search()
  await button(detail, part.name).click()
  await expect(detail.getByRole('heading', { name: part.name, exact: true })).toBeVisible()
  const after = await until(id, 'forward', first.progress)
  assert.equal(after.part, item)
  const playing = []
  for (const [tag] of channels) {
    const row = await state(tag)
    assert.ok(row.playing, tag + ' stopped during selection')
    playing.push(row)
  }
  if (slug === 'reventon') {
    await button(detail, '制动盘与盘帽').click()
    await expect(button(detail, '制动盘与盘帽')).toHaveAttribute('aria-pressed', 'true')
    assert.ok((await state(id)).playing, 'Layer paused separation')
    await page.waitForTimeout(540)
    await page.screenshot({ path: output + '/reventon-disc.png' })
  }
  await button(tools, '更多操作').click()
  await button(detail, '复原结构').click()
  const restored = []
  for (const [tag] of channels) restored.push(await until(tag, 'home'))
  const live = await page.evaluate(() => ({
    same:
      window.__demo.renderer === window.__demo.scene.renderer.instance &&
      window.__demo.canvas === document.querySelector('canvas'),
    count: document.querySelectorAll('canvas').length,
  }))
  assert.deepEqual(live, { same: true, count: 1 })
  return { part: item, first, after, playing, restored, live }
}
try {
  for (const [slug, channels] of tasks) {
    await page.goto(base + '/?product=' + slug + '&renderPipeline=' + pipeline, {
      waitUntil: 'domcontentloaded',
    })
    await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready', {
      timeout: 240000,
    })
    await expect(page.locator('.wb-stage')).toHaveAttribute('data-render-backend', backend)
    await expect(page.locator('canvas')).toHaveCount(1)
    await bridge(page, true)
    await page.waitForTimeout(1450)
    const row = { slug, actions: [] }
    report.products.push(row)
    await page.screenshot({ path: output + '/' + slug + '-whole.png' })
    row.pick = await pickModel(slug)
    console.log(slug, 'picked', row.pick.id)
    for (const channel of channels) {
      row.actions.push(await exercise(channel))
      await page.waitForTimeout(720)
    }
    row.selected = await checkSelection(slug, channels)
    console.log(slug, 'selection and restore passed')
  }
  assert.deepEqual(report.errors, [])
  report.passed = true
} catch (e) {
  report.failure = String(e).slice(0, 630)
  await page.screenshot({ path: output + '/failure.png' }).catch(() => {})
  throw e
} finally {
  await browser.close()
  await writeFile(output + '/report.json', JSON.stringify(report, null, 2) + '\n')
}
