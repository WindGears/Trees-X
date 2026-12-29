/* global window, document, requestAnimationFrame */
// Desktop-only, read-only acceptance of the calibrated piano in the visitor.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge, viewport, inputPoint, hotspotEvidence } from '../demo/browser-check.mjs'
import { base, backend, pipeline, readOnly } from './local-run.mjs'
import { sampleMotion } from './sample-motion.mjs'
import { loadTS } from './stroke-geometry.mjs'
import { csv, json, readProduct, sha256 } from './evidence-files.mjs'
const { register } = await loadTS('pianoMechanism/register')
const { chainEnd } = await loadTS('pianoCandidate')
const rig = await json('public/models/bundles/kimi-piano/v1/rig.json')
const { notes } = register(rig.parts)
const config = await readProduct('piano-kimi-v1')
const out = 'artifacts/graduation/acceptance/piano-parts-' + backend
await mkdir(out, { recursive: true })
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
const report = { base, backend, browser: browser.version(), passed: false, errors: [], notes: [] }
page.on('pageerror', (e) => report.errors.push(e.message.slice(0, 230)))
page.on('console', (m) => {
  if (m.type() === 'error' || /GL_OUT_OF_MEMORY|CONTEXT_LOST|not found on geometry/.test(m.text()))
    report.errors.push(m.text().slice(0, 200))
})
const button = (parent, name) => parent.getByRole('button', { name, exact: true })
const detail = page.locator('.museum-inspector')
const panel = detail.locator('.piano-part')
const tool = page.locator('.museum-tools')
const dock = page.locator('.museum-dock')
report.images = []
async function photo(name) {
  const file = name + '.png'
  await page.screenshot({ path: out + '/' + file, timeout: 18000 })
  report.images.push({ file, sha256: await sha256(out + '/' + file) })
}
const state = () =>
  page.evaluate(() => {
    const { motion, scene, store } = window.__demo,
      s = motion.states.value['sound-path']
    return {
      playing: s.playing,
      paused: s.paused,
      progress: s.progress,
      target: s.target,
      id: store.selectedPart,
      scope: store.partScope,
      eye: scene.camera.activeCamera.value.position.toArray(),
    }
  })
async function waitAt(t) {
  await page.waitForFunction(
    (t) => {
      const s = window.__demo.motion.states.value['sound-path']
      return !s.playing && Math.abs(s.progress - t / 7) < 0.00001
    },
    t,
    { timeout: 35000 },
  )
}
async function search(i, term = config.hotspots[i].name) {
  const h = config.hotspots[i]
  await detail.getByLabel('查找部件', { exact: true }).fill(term)
  if (term === '中央C') await expect(detail.getByLabel('部件数量')).toHaveText('9 / 823')
  await button(detail, h.name).click()
  await expect(detail.getByRole('heading', { name: h.name, exact: true })).toBeVisible()
  await expect(panel).toContainText(h.description)
}
const profile = config.views.find((v) => v.id === 'piano-key-action')
async function sideView(photoName) {
  const before = await state()
  await button(tool, '视角').click()
  await button(detail, profile.label).click()
  await page.waitForFunction(
    (eye) =>
      window.__demo.scene.camera.activeCamera.value.position
        .toArray()
        .every((v, i) => Math.abs(v - eye[i]) < 1e-5),
    profile.position,
  )
  await button(tool, '视角').click()
  const shown = await state()
  assert.equal(shown.progress, before.progress)
  assert.equal(shown.paused, before.paused)
  if (photoName) {
    await page.waitForTimeout(450)
    await photo(photoName)
  }
  return shown
}
// Compare the live leader against the projected bounds of its visible geometry.
async function leader(name) {
  const selector = '.wb-hotspot[data-layout-visible="true"]'
  await page.locator(selector).first().waitFor({ state: 'visible' })
  const ids = await page
    .locator(selector)
    .evaluateAll((items) => items.map((el) => el.dataset.part))
  const part = config.hotspots.find((h) => ids.includes(h.id))
  assert(part, 'No visible piano leader at ' + name)
  const anchor = await hotspotEvidence(page, { rig, product: { presentation: config } }, part)
  assert(
    anchor.labelVisible && anchor.anchorErrorPx !== null && anchor.anchorErrorPx <= 1.5,
    JSON.stringify(anchor),
  )
  report[name] = { id: part.id, anchorErrorPx: anchor.anchorErrorPx }
}
// Click a face in the actual canvas and require its semantic details.
async function pickBoard() {
  const selected = config.hotspots[102]
  await page.waitForTimeout(500)
  await leader('flatMarker')
  const point = await page.evaluate((name) => {
    const { scene, canvas } = window.__demo
    const table = scene.scene.value.getObjectByName('piano-parts-table')
    const camera = scene.camera.activeCamera.value,
      rect = canvas.getBoundingClientRect()
    const a = camera.position.clone(),
      b = a.clone(),
      c = a.clone()
    let best = 0,
      hit
    for (const m of table.children) {
      if (!m.visible || m.userData.pianoPart !== name) continue
      const {
        index,
        attributes: { position },
      } = m.geometry
      const project = (v, i) =>
        v
          .fromBufferAttribute(position, index?.getX(i) ?? i)
          .applyMatrix4(m.matrixWorld)
          .project(camera)
      for (let j = 0; j < (index?.count ?? position.count); j += 3) {
        project(a, j)
        project(b, j + 1)
        project(c, j + 2)
        const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
        if (area <= best) continue
        const x = rect.x + rect.width * (0.5 + (a.x + b.x + c.x) / 6)
        const y = rect.y + rect.height * (0.5 - (a.y + b.y + c.y) / 6)
        if (document.elementFromPoint(x, y) !== canvas) continue
        best = area
        hit = { x, y }
      }
    }
    return hit
  }, selected.node)
  assert(point)
  await page.mouse.click(point.x, point.y)
  await expect(detail.getByRole('heading', { name: selected.name, exact: true })).toBeVisible()
  assert.equal((await state()).id, selected.id)
  report.canvasPick = { ...point, id: selected.id }
}
async function continuous() {
  const point = await inputPoint(page)
  await button(dock, '全部平铺').click()
  await page.waitForFunction(() => window.__demo.motion.states.value['sound-path'].progress > 0.035)
  const first = await state()
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  await page.mouse.move(point.x + 74, point.y + 23, { steps: 6 })
  await page.mouse.up()
  await page.mouse.wheel(0, -150)
  await page.waitForTimeout(210)
  const moved = await state()
  assert(moved.playing && moved.progress > first.progress)
  assert.notDeepEqual(moved.eye, first.eye)
  await button(tool, '部件').click()
  await search(435)
  const focused = await state()
  assert(focused.playing && focused.progress > moved.progress)
  await button(dock, '暂停').click()
  const held = await state()
  await page.waitForTimeout(320)
  assert(held.paused && !held.playing)
  assert.equal((await state()).progress, held.progress)
  report.sidePaused = await sideView()
  await button(dock, '继续').click()
  await page.waitForFunction(
    (p) => window.__demo.motion.states.value['sound-path'].progress > p + 0.01,
    held.progress,
  )
  const resumed = await state()
  await button(dock, '整机').click()
  await waitAt(0)
  report.continuous = { first, moved, focused, held, resumed, home: await state() }
}
async function operate() {
  await button(tool, '部件').click()
  await detail.getByLabel('查找部件', { exact: true }).fill('')
  await expect(detail.getByLabel('部件数量')).toHaveText('823 / 823')
  await search(notes[39].slot.front, '中央C')
  await button(panel, '单独查看').click()
  await page.waitForTimeout(970)
  await photo('middle-c')
  await button(panel, '查看本键传动').click()
  await page.waitForTimeout(900)
  await button(panel, '试按本键').click()
  await page.waitForFunction(() => window.__demo.motion.states.value['sound-path'].playing)
  await page.waitForTimeout(780)
  await photo('middle-c-motion')
  await waitAt(chainEnd)
  await button(panel, '部件列表').click()
  await search(814)
  await button(panel, '查看延音传动').click()
  await page.waitForTimeout(900)
  await photo('pedal-rest')
  await button(panel, '踩下右踏板').click()
  await waitAt(6)
  await photo('pedal-down')
  const pedal = await page.evaluate(() => {
    const scene = window.__demo.scene.scene.value,
      root = scene.getObjectByName('piano-fitted-study')
    return {
      heads: root.children
        .flatMap((o) => o.children)
        .filter((m) => m.name.endsWith('_damper') && m.visible && m.matrix.elements[13] > 0.005)
        .length,
      up: root.children[758].children[0].matrix.elements[13],
      pedal: root.children[814].children[0].matrix.elements[1],
      tray: root.children[717].children[0].matrix.elements[1],
    }
  })
  report.pedal = pedal
  assert.equal(pedal.heads, 71)
  assert(pedal.up > 0 && pedal.pedal > 0 && pedal.tray < 0)
  await button(panel, '松开右踏板').click()
  await waitAt(6.18)
  await button(panel, '部件列表').click()
  await search(811)
  await expect(button(panel, '查看延音传动')).toHaveCount(0)
  await button(panel, '回到本段').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button(dock, '整机').click()
  await waitAt(0)
  report.sideRest = await sideView('keyboard-side')
  await button(dock, '剖切').click()
  await waitAt(1)
  report.sideStrike = await sideView('keyboard-action')
  await leader('assembledMarker')
  await button(dock, '全部平铺').click()
  await waitAt(7)
  await pickBoard()
  await button(tool, '部件').click()
  await search(notes[40].slot.wippen, 'C#4')
  await button(panel, '查看本键传动').click()
  await button(panel, '切换击弦位置').click()
  await waitAt(1)
  await photo('c-sharp-4')
  await button(panel, '切换击弦位置').click()
  await waitAt(0.68)
  await button(panel, '部件列表').click()
  await search(435)
  await button(panel, '单独查看').click()
  await photo('lid')
}
async function allSelectors() {
  // Flush Vue between inputs. The projection is computed from the live camera
  // and real triangle indices of each isolated body. No app-only test hooks.
  const rows = await page.evaluate(async (notes) => {
    const { store, scene, renderer, canvas } = window.__demo
    const camera = scene.camera.activeCamera.value
    const root = scene.scene.value.getObjectByName('piano-fitted-study')
    const table = scene.scene.value.getObjectByName('piano-parts-table')
    const pos = camera.position.clone()
    const rows = []
    const frame = () => new Promise((r) => requestAnimationFrame(r))
    store.motion('seek', 'sound-path', 1)
    for (const [i, h] of store.presentation.hotspots.entries()) {
      store.focus(h.id)
      store.inspectScope('assembly')
      await Promise.resolve()
      if (i % 16 === 0) await frame()
      camera.updateMatrixWorld(true)
      const v = root.children[i]
      let faces = 0,
        meshes = 0
      let left = Infinity,
        right = -Infinity,
        top = -Infinity,
        bottom = Infinity,
        clipped = false
      root.traverseVisible((m) => {
        if (!m.isMesh || !camera.layers.test(m.layers)) return
        if (m.parent !== v) throw Error('Unexpected visible mesh ' + m.name + ' on ' + h.name)
        const g = m.geometry,
          a = g.attributes.position
        faces += (g.index?.count ?? a.count) / 3
        meshes++
        for (let j = 0; j < a.count; j++) {
          pos.fromBufferAttribute(a, j).applyMatrix4(m.matrixWorld).project(camera)
          left = Math.min(left, pos.x)
          right = Math.max(right, pos.x)
          top = Math.max(top, pos.y)
          bottom = Math.min(bottom, pos.y)
          if (Math.abs(pos.z) >= 1) clipped = true
        }
      })
      if (table.visible || !root.visible || !meshes || !faces || v.name !== h.node)
        throw Error('Missing isolated mesh ' + h.name)
      const x = Math.round(((right - left) * canvas.clientWidth) / 2),
        y = Math.round(((top - bottom) * canvas.clientHeight) / 2)
      rows.push({
        id: h.id,
        name: h.name,
        meshes,
        faces,
        x,
        y,
        clipped:
          clipped ||
          Math.max(Math.abs(left), Math.abs(right), Math.abs(top), Math.abs(bottom)) > 1.002,
      })
    }
    const strikes = []
    for (const n of notes) {
      const { key, front, wippen, hammer, damper } = n.slot
      store.focus(store.presentation.hotspots[front].id)
      store.inspectScope('linkage')
      await Promise.resolve()
      store.motion('seek', 'sound-path', 0)
      const section = scene.scene.value.getObjectByName('piano-bearing-section')
      if (!section?.geometry?.attributes.position?.count || !section.visible)
        throw Error('Missing bearing section ' + n.pitch)
      const pin = root.children[hammer].children[0],
        base = pin.matrix.clone()
      store.motion('seek', 'sound-path', 1 / 7)
      const visible = root.children.filter((g) => g.children.some((m) => m.visible))
      const count = visible.length
      const set = new Set(Object.values(n.slot).filter((v) => v !== undefined))
      if (count !== set.size || visible.some((m) => !set.has(root.children.indexOf(m))))
        throw Error('Wrong linkage ' + n.pitch)
      const a = (i) => root.children[i].children[0].matrix.elements[1]
      if (a(hammer) < 0.27 || a(key) <= 0 || a(front) !== a(key) || a(wippen) >= 0)
        throw Error('Motion direction ' + n.pitch)
      if (damper !== undefined && root.children[damper].children[0].matrix.elements[13] < 0.005)
        throw Error('Lift ' + n.pitch)
      store.motion('seek', 'sound-path', 0)
      if (!pin.matrix.equals(base)) throw Error('Hammer did not return ' + n.pitch)
      strikes.push([n.pitch, count])
      if (n.i % 11 === 0) await frame()
    }
    store.view('perspective')
    await frame()
    if (scene.scene.value.getObjectByName('piano-bearing-section'))
      throw Error('Orphan bearing section')
    if (
      scene.renderer.instance !== renderer ||
      document.querySelector('canvas') !== canvas ||
      document.querySelectorAll('canvas').length !== 1
    )
      throw Error('Canvas or renderer changed')
    return { rows, strikes }
  }, notes)
  report.notes = rows.strikes
  report.entries = rows.rows.length
  const flat = rows.rows
  await csv(out + '/projection.csv', [
    ['节点', '名称', '网格', '三角面', '投影宽度', '投影高度', '超出视口'],
    ...flat.map((o) => Object.values(o)),
  ])
  const bad = flat.filter((v) => v.clipped || !v.x || !v.y)
  const audit = await json('artifacts/graduation/mechanics/piano/audit.json')
  assert.equal(
    flat.reduce((s, x) => s + x.faces, 0),
    audit.triangles,
  )
  assert.equal(flat.length, 823)
  assert.equal(rows.strikes.length, 88)
  assert.deepEqual(bad.slice(0, 8), [])
  report.minSize = Math.min(...flat.map((v) => Math.max(v.x, v.y)))
}
try {
  await page.goto(base + '/?product=piano-cfx&renderPipeline=' + pipeline, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.locator('.workbench')).toHaveAttribute('data-status', 'ready', {
    timeout: 170000,
  })
  await expect(page.locator('.wb-stage')).toHaveAttribute('data-render-backend', backend)
  await bridge(page, true)
  // Verify each presented field on the actual API-loaded product, including
  // invisible markers. Ignore null optional fields filled by the server.
  const live = await page.evaluate(() => {
    const { hotspots, views, guide } = window.__demo.store.presentation
    return { hotspots, views, guide }
  })
  for (const [key, fields] of [
    ['hotspots', ['id', 'node', 'name', 'description', 'group', 'marker', 'cameraOffset']],
    ['views', ['id', 'position', 'target', 'label']],
    ['guide', ['id', 'title', 'view', 'description', 'progress']],
  ]) {
    const select = (rows) => rows.map((item) => fields.map((f) => item[f] ?? null))
    assert.deepEqual(select(live[key]), select(config[key]), 'Published ' + key)
  }
  report.configuration = await sha256('server/src/main/resources/presentations/piano-kimi-v1.json')
  await page.waitForTimeout(1200)
  await continuous()
  console.log('orbit, focus, pause, reverse and reset')
  await operate()
  console.log('C4, right pedal, reduced motion C#4')
  await allSelectors()
  report.sweep = await page.evaluate(sampleMotion, { slug: 'piano-cfx', channelId: 'sound-path' })
  const { check1, check2 } = report.sweep
  assert.equal(check1.samples, 101)
  assert.equal(check2.cycles, 50)
  assert.deepEqual(
    [
      check1.maxPosDelta,
      check1.maxQuatDelta,
      check1.maxExtraDelta,
      check2.maxPosDrift,
      check2.maxQuatDrift,
      check2.maxExtraDrift,
    ],
    [0, 0, 0, 0, 0, 0],
  )
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(backend, report.entries, report.notes.length, report.pedal, report.minSize)
} finally {
  if (!report.passed) await photo('error').catch(() => {})
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
