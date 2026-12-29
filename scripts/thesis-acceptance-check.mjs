/* global URL, WebGL2RenderingContext, performance, requestAnimationFrame, getComputedStyle */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { bridge, readProducts } from './demo/browser-check.mjs'

import { sampleMotion } from './graduation/sample-motion.mjs'
import { base, backend, label, readOnly } from './graduation/local-run.mjs'
const outDir = process.env.THESIS_CHECK_OUTPUT ?? 'artifacts/stage4'

const EXHIBITS = [
  {
    slug: 'typewriter-study',
    name: '机械打字机',
    channels: ['explore-layout'],
    calloutChannel: 'explore-layout',
    takeoverChannel: 'explore-layout',
  },
  {
    slug: 'piano-cfx',
    name: '三角钢琴',
    channels: ['sound-path'],
    calloutChannel: 'sound-path',
    takeoverChannel: 'sound-path',
  },
  {
    slug: 'reventon',
    name: 'Reventón 汽车',
    channels: ['open-doors', 'explore-parts'],
    calloutChannel: 'explore-parts',
    takeoverChannel: 'explore-parts',
  },
]

const CHECK3_PROGRESS_STEPS = [0, 0.25, 0.5, 0.75, 1.0]
const HUD_OBSTACLE_SELECTOR =
  '.museum-header, .museum-control-panel, .museum-tools, .museum-inspector, .museum-paint-bar, .museum-mood-bar, .museum-identity:not(.is-compact)'

await mkdir(outDir, { recursive: true })

const { products } = await readProducts(base)
const metadataBySlug = Object.fromEntries(products.map((entry) => [entry.product.slug, entry]))

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-webgpu'],
})

const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  serviceWorkers: 'block',
})

await readOnly(context)
const page = await context.newPage()
page.setDefaultTimeout(30000)

const report = {
  passed: false,
  generatedAt: new Date().toISOString(),
  baseUrl: base,
  backend: label,
  edge: browser.version(),
  viewport: { width: 1440, height: 1000 },
  errors: {
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
    httpErrors: [],
  },
  check5CrossProduct: [],
  exhibits: {},
}

const baseOrigin = new URL(base).origin

page.on('pageerror', (error) => {
  report.errors.pageErrors.push(error.message)
})
page.on('console', (msg) => {
  if (msg.type() === 'error') {
    report.errors.consoleErrors.push(msg.text())
  }
})
page.on('requestfailed', (req) => {
  report.errors.failedRequests.push({
    url: req.url(),
    reason: req.failure()?.errorText ?? 'failed',
  })
})
page.on('response', (res) => {
  if (res.status() >= 400) {
    report.errors.httpErrors.push({ url: res.url(), status: res.status() })
  }
})

async function waitTwoFrames() {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      }),
  )
}

async function waitReady(slug, remember = false, startTimeMs = performance.now()) {
  await expect(page.locator('.workbench')).toHaveAttribute('data-slug', slug, { timeout: 60000 })
  await expect(page.locator('.wb-stage')).toHaveAttribute('data-scene-status', 'ready', {
    timeout: 180000,
  })
  await expect(page.locator('.wb-stage-status')).toHaveCount(0, { timeout: 60000 })
  await expect(page.locator('canvas')).toHaveCount(1)
  const readyMs = Math.round(performance.now() - startTimeMs)
  await bridge(page, remember)
  const identity = await page.evaluate(() => {
    const scene = window.__demo.scene
    const renderer = scene.renderer.instance
    const canvas = document.querySelector('canvas')
    return {
      canvasCount: document.querySelectorAll('canvas').length,
      sameCanvas: canvas === window.__demo.canvas,
      sameRenderer: renderer === window.__demo.renderer,
      isWebGPUBackend: renderer.backend?.isWebGPUBackend === true,
      webgl2: renderer.getContext?.() instanceof WebGL2RenderingContext,
      backendAttr: document.querySelector('.wb-stage')?.getAttribute('data-render-backend'),
      productRoots: scene.scene.value.children
        .filter((node) => node.userData?.workbenchProduct)
        .map((node) => node.userData.workbenchProduct),
      usedJSHeapSize: performance.memory?.usedJSHeapSize ?? null,
    }
  })
  assert.equal(identity.canvasCount, 1, `${slug}: expected single canvas`)
  assert.equal(identity.sameCanvas, true, `${slug}: expected reused canvas`)
  assert.equal(identity.sameRenderer, true, `${slug}: expected reused renderer`)
  assert.equal(identity.isWebGPUBackend, backend === 'webgpu', slug + ' actual backend')
  if (backend === 'webgl') assert.equal(identity.webgl2, true, slug + ' actual WebGL2 context')
  assert.equal(identity.backendAttr, backend, slug + ' rendered backend')
  assert.deepEqual(identity.productRoots, [slug], `${slug}: expected single active product root`)
  return { readyMs, ...identity }
}

async function switchExhibit(name) {
  await page.locator('.museum-switch').click()
  await page.locator('.museum-switch-results button').filter({ hasText: name }).click()
}

async function unobstructedCanvasPoint() {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    if (!canvas) throw new Error('Canvas missing')
    const bounds = canvas.getBoundingClientRect()
    for (const yRatio of [0.38, 0.48, 0.58]) {
      for (const xRatio of [0.35, 0.5, 0.65, 0.78]) {
        const x = bounds.left + bounds.width * xRatio
        const y = bounds.top + bounds.height * yRatio
        if (document.elementFromPoint(x, y) === canvas) {
          return { x, y }
        }
      }
    }
    throw new Error('No unobstructed canvas point found')
  })
}

async function measureSmoothOrbitFps() {
  const point = await unobstructedCanvasPoint()
  await page.evaluate(() => {
    window.__thesisFps = {
      active: true,
      frames: 0,
      start: performance.now(),
      end: 0,
    }
    const tick = () => {
      if (!window.__thesisFps?.active) return
      window.__thesisFps.frames++
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  const steps = 20
  const started = performance.now()
  for (let i = 1; i <= steps; i++) {
    const angle = (i / steps) * Math.PI
    const dx = Math.sin(angle) * 75
    const dy = (i / steps - 0.5) * 24
    await page.mouse.move(point.x + dx, point.y + dy, { steps: 1 })
    const elapsed = performance.now() - started
    if (elapsed >= 1000) break
    const target = (i / steps) * 1000
    if (target > elapsed) {
      await page.waitForTimeout(Math.round(target - elapsed))
    }
  }
  await page.mouse.up()
  const stats = await page.evaluate(() => {
    window.__thesisFps.active = false
    window.__thesisFps.end = performance.now()
    const durationMs = window.__thesisFps.end - window.__thesisFps.start
    const fps = durationMs > 0 ? (window.__thesisFps.frames / durationMs) * 1000 : 0
    return {
      frames: window.__thesisFps.frames,
      durationMs: Math.round(durationMs),
      fps: Number(fps.toFixed(2)),
      usedJSHeapSize: performance.memory?.usedJSHeapSize ?? null,
    }
  })
  return stats
}

async function seekAndSettle(actionId, value) {
  await page.evaluate(
    ({ id, target }) => {
      window.__demo.store.motion('seek', id, target)
    },
    { id: actionId, target: value },
  )
  await page.waitForFunction(
    ({ id, target }) => {
      const state = window.__demo.motion.states.value[id]
      return Boolean(state && !state.playing && Math.abs(state.progress - target) < 1e-6)
    },
    { id: actionId, target: value },
  )
  await waitTwoFrames()
}

async function closeInspectorIfOpen() {
  const closeBtn = page.getByRole('button', { name: '关闭检查面板', exact: true })
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click()
    await expect(page.locator('.museum-inspector')).toHaveCount(0, { timeout: 5000 })
  }
}

async function resetPerspectiveAndChannels(channels) {
  await closeInspectorIfOpen()
  for (const ch of channels) {
    await seekAndSettle(ch, 0)
  }
  await page.evaluate(() => {
    window.__demo.store.view('perspective')
  })
  await waitCameraSettled()
}

async function waitCameraSettled(timeoutMs = 2000) {
  await page.evaluate(
    (limitMs) =>
      new Promise((resolve) => {
        const camera = window.__demo.scene.camera.activeCamera.value
        let lastPos = camera.position.toArray()
        let lastQuat = camera.quaternion.toArray()
        let stableCount = 0
        const deadline = performance.now() + limitMs
        const check = () => {
          const pos = camera.position.toArray()
          const quat = camera.quaternion.toArray()
          const posMoved = Math.max(
            Math.abs(pos[0] - lastPos[0]),
            Math.abs(pos[1] - lastPos[1]),
            Math.abs(pos[2] - lastPos[2]),
          )
          const quatMoved = Math.max(
            Math.abs(quat[0] - lastQuat[0]),
            Math.abs(quat[1] - lastQuat[1]),
            Math.abs(quat[2] - lastQuat[2]),
            Math.abs(quat[3] - lastQuat[3]),
          )
          if (posMoved < 1e-5 && quatMoved < 1e-5) {
            stableCount++
            if (stableCount >= 3 || performance.now() >= deadline) {
              resolve()
              return
            }
          } else {
            stableCount = 0
          }
          lastPos = pos
          lastQuat = quat
          if (performance.now() >= deadline) {
            resolve()
            return
          }
          requestAnimationFrame(check)
        }
        requestAnimationFrame(check)
      }),
    timeoutMs,
  )
  await waitTwoFrames()
}

async function checkMotion(slug, channelId, channels) {
  for (const ch of channels) await seekAndSettle(ch, 0)
  const result = await page.evaluate(sampleMotion, { slug, channelId })
  for (const stage of Object.values(result)) {
    for (const [field, value] of Object.entries(stage)) {
      if (field.startsWith('max'))
        assert.ok(
          Number.isFinite(value) && value < 1e-6,
          slug + '/' + channelId + ' ' + field + ' ' + value,
        )
    }
  }
  console.log(slug, channelId, JSON.stringify(result))
  return result
}

async function waitCalloutsSettled() {
  await page.waitForFunction(
    () => {
      const buttons = [...document.querySelectorAll('button.wb-hotspot')]
      const visible = buttons.filter((el) => {
        const style = getComputedStyle(el)
        return (
          !el.hidden &&
          style.visibility !== 'hidden' &&
          el.dataset.layoutVisible === 'true' &&
          Number(style.opacity) > 0.95
        )
      })
      return visible.length > 0
    },
    null,
    { timeout: 5000 },
  )
  await waitCameraSettled(1200)
  await page.waitForTimeout(380)
  await waitTwoFrames()
}

async function runCheck3(slug, channelId, allChannels, metadata) {
  await resetPerspectiveAndChannels(allChannels)
  const hotspots = metadata.product.presentation.hotspots
  const rigParts = metadata.rig?.parts ?? []
  const adapter = metadata.product.presentation.source.adapter
  const firstMarker = hotspots.find((h) => h.marker !== false) ?? hotspots[0]
  const steps = []

  for (const progress of CHECK3_PROGRESS_STEPS) {
    await seekAndSettle(channelId, progress)
    if (progress === 0) {
      await page.evaluate((partId) => {
        window.__demo.store.focus(partId)
      }, firstMarker.id)
      await waitCalloutsSettled()
    } else {
      await waitCalloutsSettled()
    }

    const measurement = await page.evaluate(
      ({ hotspots, rigParts, adapter, hudSelector }) => {
        const sceneState = window.__demo.scene
        const camera = sceneState.camera.activeCamera.value
        const root = sceneState.scene.value.children.find((node) => node.userData?.workbenchProduct)
        const canvas = document.querySelector('canvas')
        const svg = document.querySelector('.wb-callout-lines')
        if (!root || !canvas || !svg) {
          throw new Error('Missing scene root, canvas, or callout SVG')
        }
        root.updateMatrixWorld(true)
        camera.updateMatrixWorld(true)
        const canvasRect = canvas.getBoundingClientRect()
        const svgRect = svg.getBoundingClientRect()

        const visibleButtons = [...document.querySelectorAll('button.wb-hotspot')]
          .filter((el) => {
            const style = getComputedStyle(el)
            return (
              !el.hidden &&
              style.visibility !== 'hidden' &&
              el.dataset.layoutVisible === 'true' &&
              Number(style.opacity) > 0.95
            )
          })
          .map((el) => {
            const r = el.getBoundingClientRect()
            return {
              id: el.dataset.part,
              name: el.textContent.trim(),
              rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
            }
          })

        const hotspotMap = new Map(hotspots.map((h) => [h.id, h]))
        const rigPartMap = new Map(rigParts.map((p) => [p.node, p]))
        const errors = []
        const worldVec = camera.position.clone()

        for (const btn of visibleButtons) {
          const hotspot = hotspotMap.get(btn.id)
          if (!hotspot) throw new Error(`Unknown hotspot id ${btn.id}`)
          const node = root.getObjectByName(hotspot.node)
          if (!node) throw new Error(`Missing Three node ${hotspot.node}`)
          const rigPart = rigPartMap.get(hotspot.node)
          if (adapter === 'piano-v1' && rigPart && !hotspot.anchor) {
            const min = [Infinity, Infinity, Infinity]
            const max = [-Infinity, -Infinity, -Infinity]
            let found = false
            const fitted = root.userData.pianoMechanism === 'grand-action-1'
            const surfaces = fitted
              ? [
                  node,
                  ...root
                    .getObjectByName('piano-parts-table')
                    .children.filter((m) => m.userData.pianoPart === hotspot.node),
                ]
              : [...rigPart.section, ...rigPart.flat].map((name) => root.getObjectByName(name))
            for (const part of surfaces) {
              part?.traverse((mesh) => {
                if (!mesh.isMesh) return
                for (let cur = mesh; cur; cur = cur.parent) {
                  if (!cur.visible) return
                }
                if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
                const box = mesh.geometry.boundingBox?.clone().applyMatrix4(mesh.matrixWorld)
                if (!box) return
                found = true
                box.min.toArray().forEach((v, idx) => {
                  if (v < min[idx]) min[idx] = v
                })
                box.max.toArray().forEach((v, idx) => {
                  if (v > max[idx]) max[idx] = v
                })
              })
            }
            if (found) {
              worldVec.fromArray(min.map((v, idx) => (v + max[idx]) / 2))
            } else {
              if (fitted) throw Error('No displayed geometry for ' + hotspot.node)
              root.children[0].localToWorld(worldVec.fromArray(rigPart.restPoint))
            }
          } else {
            node.localToWorld(worldVec.fromArray(hotspot.anchor ?? [0, 0, 0]))
          }

          const projected = worldVec.clone().project(camera)
          const expectedX = (projected.x * 0.5 + 0.5) * canvasRect.width
          const expectedY = (-projected.y * 0.5 + 0.5) * canvasRect.height

          const circle = [...svg.querySelectorAll('circle[data-part]')].find(
            (c) => c.dataset.part === btn.id,
          )
          if (!circle) throw new Error(`Missing SVG circle for ${btn.id}`)
          const cx = Number(circle.getAttribute('cx'))
          const cy = Number(circle.getAttribute('cy'))
          const renderedX = svgRect.left + cx - canvasRect.left
          const renderedY = svgRect.top + cy - canvasRect.top
          const errorPx = Math.hypot(renderedX - expectedX, renderedY - expectedY)
          errors.push({ id: btn.id, errorPx })
        }

        const overlaps = (a, b, tolerance) =>
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > tolerance &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > tolerance

        let labelOverlapCount = 0
        for (let i = 0; i < visibleButtons.length; i++) {
          for (let j = i + 1; j < visibleButtons.length; j++) {
            if (overlaps(visibleButtons[i].rect, visibleButtons[j].rect, 0.5)) {
              labelOverlapCount++
            }
          }
        }

        const hudRects = [...document.querySelectorAll(hudSelector)]
          .filter((el) => {
            const style = getComputedStyle(el)
            const r = el.getBoundingClientRect()
            return (
              style.display !== 'none' &&
              style.visibility !== 'hidden' &&
              Number(style.opacity) > 0.05 &&
              r.width > 0 &&
              r.height > 0
            )
          })
          .map((el) => {
            const r = el.getBoundingClientRect()
            return {
              className: el.className,
              rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
            }
          })

        let hudCollisionCount = 0
        const hudCollisions = []
        for (const btn of visibleButtons) {
          for (const hud of hudRects) {
            if (overlaps(btn.rect, hud.rect, 2)) {
              hudCollisionCount++
              hudCollisions.push({ label: btn.id, hud: hud.className })
            }
          }
        }

        const maxAnchorErrorPx = errors.length
          ? Math.max(...errors.map((e) => e.errorPx))
          : Infinity
        const meanAnchorErrorPx = errors.length
          ? errors.reduce((sum, e) => sum + e.errorPx, 0) / errors.length
          : Infinity

        return {
          sampleCount: errors.length,
          maxAnchorErrorPx: Number(maxAnchorErrorPx.toFixed(4)),
          meanAnchorErrorPx: Number(meanAnchorErrorPx.toFixed(4)),
          labelOverlapCount,
          hudCollisionCount,
          hudCollisions,
        }
      },
      { hotspots, rigParts, adapter, hudSelector: HUD_OBSTACLE_SELECTOR },
    )

    assert.ok(measurement.sampleCount > 0, `${slug} progress=${progress}: expected sampleCount > 0`)
    assert.ok(
      measurement.maxAnchorErrorPx <= 2.5,
      `${slug} progress=${progress}: maxAnchorErrorPx ${measurement.maxAnchorErrorPx} > 2.5`,
    )
    assert.equal(
      measurement.labelOverlapCount,
      0,
      `${slug} progress=${progress}: labelOverlapCount must be 0`,
    )

    assert.equal(
      measurement.hudCollisionCount,
      0,
      `${slug} progress=${progress} overlaps controls: ${JSON.stringify(measurement.hudCollisions)}`,
    )
    steps.push({ progress, ...measurement })

    if (progress === 0) {
      await resetPerspectiveAndChannels(allChannels)
    }
  }

  await resetPerspectiveAndChannels(allChannels)
  return {
    channelId,
    steps,
    maxAnchorErrorPx: Number(Math.max(...steps.map((s) => s.maxAnchorErrorPx)).toFixed(4)),
    meanAnchorErrorPx: Number(
      (
        steps.reduce((sum, s) => sum + s.meanAnchorErrorPx * s.sampleCount, 0) /
        steps.reduce((sum, s) => sum + s.sampleCount, 0)
      ).toFixed(4),
    ),
    totalSamples: steps.reduce((sum, s) => sum + s.sampleCount, 0),
    labelOverlapCount: steps.reduce((sum, s) => sum + s.labelOverlapCount, 0),
    hudCollisionCount: steps.reduce((sum, s) => sum + s.hudCollisionCount, 0),
  }
}

async function runCheck4(slug, channelId, allChannels) {
  await resetPerspectiveAndChannels(allChannels)
  await page.evaluate((id) => {
    window.__demo.store.motion('play', id, 1)
  }, channelId)

  await page.waitForFunction(
    (id) => {
      const st = window.__demo.motion.states.value[id]
      return Boolean(st && st.playing === true && st.progress >= 0.08 && st.progress <= 0.85)
    },
    channelId,
    { timeout: 15000 },
  )

  const sample = () =>
    page.evaluate((id) => {
      const st = window.__demo.motion.states.value[id]
      const camera = window.__demo.scene.camera.activeCamera.value
      return {
        playing: st.playing,
        paused: st.paused,
        progress: st.progress,
        eye: camera.position.toArray(),
      }
    }, channelId)
  const point = await unobstructedCanvasPoint()
  const before = await sample()
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  await page.mouse.move(point.x + 90, point.y + 12, { steps: 4 })
  await page.mouse.up()
  await page.mouse.wheel(0, -80)
  await page.locator('.wb-stage').press('ArrowRight')
  await expect.poll(async () => (await sample()).progress).toBeGreaterThan(before.progress + 0.01)
  const after = await sample()
  assert.equal(after.playing, true, slug + '/' + channelId + ': input interrupted playback')
  assert.notDeepEqual(after.eye, before.eye)
  const pauseButton = page.locator('.museum-dock .museum-playback')
  await expect(pauseButton).toContainText('暂停')
  await pauseButton.click()
  const stopped = await sample()
  assert.equal(stopped.playing, false)
  assert.equal(stopped.paused, true)
  const frozenProgress = stopped.progress
  await page.mouse.move(point.x, point.y)
  await page.mouse.wheel(0, 80)
  assert.ok(
    Number.isFinite(frozenProgress) && frozenProgress > 0 && frozenProgress < 0.99,
    `${slug}/${channelId}: unexpected frozenProgress ${frozenProgress}`,
  )

  await page.waitForTimeout(400)
  const afterHoldProgress = await page.evaluate(
    (id) => window.__demo.motion.states.value[id]?.progress,
    channelId,
  )
  const driftAfterPause = Math.abs(afterHoldProgress - frozenProgress)
  assert.ok(
    driftAfterPause < 0.01,
    `${slug}/${channelId}: snap-back drift ${driftAfterPause} >= 0.01`,
  )

  const resumeButton = page.locator('.museum-dock .museum-playback')
  await expect(resumeButton).toBeVisible()
  await expect(resumeButton).toContainText('继续')
  await resumeButton.click()

  await page.waitForFunction(
    ({ id, from }) => {
      const st = window.__demo.motion.states.value[id]
      return Boolean(st && st.progress > from + 0.02)
    },
    { id: channelId, from: frozenProgress },
    { timeout: 10000 },
  )
  const resumedProgress = await page.evaluate(
    (id) => window.__demo.motion.states.value[id]?.progress,
    channelId,
  )

  await seekAndSettle(channelId, 0)
  return {
    channelId,
    beforeDrag: Number(before.progress.toFixed(4)),
    afterDrag: Number(after.progress.toFixed(4)),
    frozenProgress: Number(frozenProgress.toFixed(4)),
    afterHoldProgress: Number(afterHoldProgress.toFixed(4)),
    driftAfterPause: Number(driftAfterPause.toFixed(6)),
    resumedProgress: Number(resumedProgress.toFixed(4)),
    resumeObserved: resumedProgress > frozenProgress + 0.02,
  }
}

try {
  // Check 5: Clean start at / -> 开始互动 -> switch via .museum-switch across all 3 exhibits -> back to typewriter
  await page.goto(backend === 'webgpu' ? base : base + '/?renderPipeline=webgl', {
    waitUntil: 'domcontentloaded',
    timeout: 90000,
  })
  await expect(page.locator('.museum')).toHaveAttribute('data-gallery-mode', 'cover')
  await expect(page.locator('canvas')).toHaveCount(0)

  let stepStart = performance.now()
  await page.getByRole('button', { name: '开始互动', exact: true }).click()
  const twEntry = await waitReady('typewriter-study', true, stepStart)
  const twPerf = await measureSmoothOrbitFps()
  report.check5CrossProduct.push({
    step: 'enter-typewriter-study',
    slug: 'typewriter-study',
    ...twEntry,
    orbitDragPerf: twPerf,
  })

  stepStart = performance.now()
  await switchExhibit('三角钢琴')
  const pianoEntry = await waitReady('piano-cfx', false, stepStart)
  const pianoPerf = await measureSmoothOrbitFps()
  report.check5CrossProduct.push({
    step: 'switch-piano-cfx',
    slug: 'piano-cfx',
    ...pianoEntry,
    orbitDragPerf: pianoPerf,
  })

  stepStart = performance.now()
  await switchExhibit('Reventón')
  const reventonEntry = await waitReady('reventon', false, stepStart)
  const reventonPerf = await measureSmoothOrbitFps()
  report.check5CrossProduct.push({
    step: 'switch-reventon',
    slug: 'reventon',
    ...reventonEntry,
    orbitDragPerf: reventonPerf,
  })

  stepStart = performance.now()
  await switchExhibit('机械打字机')
  const twReturn = await waitReady('typewriter-study', false, stepStart)
  const twReturnPerf = await measureSmoothOrbitFps()
  report.check5CrossProduct.push({
    step: 'return-typewriter-study',
    slug: 'typewriter-study',
    ...twReturn,
    orbitDragPerf: twReturnPerf,
  })

  // Checks 1-4 across all 3 formal GLBs on the same renderer.
  for (let idx = 0; idx < EXHIBITS.length; idx++) {
    const exhibit = EXHIBITS[idx]
    if (idx > 0) {
      await switchExhibit(exhibit.name)
      await waitReady(exhibit.slug, false)
    }
    const meta = metadataBySlug[exhibit.slug]
    const actualProgressIds = meta.product.presentation.actions
      .filter((a) => a.kind === 'progress')
      .map((a) => a.id)
    assert.deepEqual(
      [...actualProgressIds].sort(),
      [...exhibit.channels].sort(),
      `${exhibit.slug}: progress action mismatch`,
    )

    const check1 = []
    const check2 = []
    for (const ch of exhibit.channels) {
      const checked = await checkMotion(exhibit.slug, ch, exhibit.channels)
      check1.push(checked.check1)
      check2.push(checked.check2)
    }
    const check3 = await runCheck3(exhibit.slug, exhibit.calloutChannel, exhibit.channels, meta)
    const check4 = await runCheck4(exhibit.slug, exhibit.takeoverChannel, exhibit.channels)

    report.exhibits[exhibit.slug] = {
      name: exhibit.name,
      check1Reversibility: check1,
      check2FiftyCycles: check2,
      check3CalloutProjection: check3,
      check4DragTakeover: check4,
    }
  }

  assert.equal(
    report.errors.pageErrors.length,
    0,
    `Unexpected pageErrors: ${JSON.stringify(report.errors.pageErrors)}`,
  )
  assert.equal(
    report.errors.consoleErrors.length,
    0,
    `Unexpected consoleErrors: ${JSON.stringify(report.errors.consoleErrors)}`,
  )
  assert.equal(
    report.errors.failedRequests.length,
    0,
    `Unexpected failedRequests: ${JSON.stringify(report.errors.failedRequests)}`,
  )
  assert.equal(
    report.errors.httpErrors.length,
    0,
    `Unexpected httpErrors: ${JSON.stringify(report.errors.httpErrors)}`,
  )
  assert.ok(
    report.check5CrossProduct.every((step) => step.backendAttr === backend && step.sameRenderer),
    'All transitions must keep a single renderer',
  )
  assert.equal(baseOrigin.startsWith('http'), true)

  report.passed = true
} catch (error) {
  report.failure = error instanceof Error ? error.stack || error.message : String(error)
  process.exitCode = 1
} finally {
  await browser.close()
  await writeFile(`${outDir}/thesis-acceptance-report.json`, JSON.stringify(report, null, 2) + '\n')

  const lines = [
    '# 桌面展示联合验收报告',
    '',
    `- **测试地址**：\`${report.baseUrl}\`（1440×1000，无头 Edge ${label}，默认 \`reducedMotion\`）`,
    `- **执行时间**：\`${report.generatedAt}\``,
    `- **总体结果**：${report.passed ? '**通过（PASS）**' : '**未通过（FAIL）**'}`,
    `- **运行时错误**：pageerror \`${report.errors.pageErrors.length}\` · console error \`${report.errors.consoleErrors.length}\` · requestfailed \`${report.errors.failedRequests.length}\` · HTTP >=400 \`${report.errors.httpErrors.length}\``,
    '',
    '## 一、Check 1 & Check 2：101 点双向可逆性与 50 轮往复检查',
    '',
    '| 展品 | 动作通道 | 节点数 | 101点位置最大差 (模型单位) | 101点姿态最大差 (1-\\|dot\\|) | 50轮位置漂移 (模型单位) | 50轮姿态漂移 (1-\\|dot\\|) |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
  ]

  for (const exhibit of EXHIBITS) {
    const data = report.exhibits[exhibit.slug]
    if (!data) continue
    for (let i = 0; i < data.check1Reversibility.length; i++) {
      const c1 = data.check1Reversibility[i]
      const c2 = data.check2FiftyCycles[i]
      lines.push(
        `| ${exhibit.name} | \`${c1.channelId}\` | ${c1.nodeCount} | ${c1.maxPosDelta.toExponential(3)} | ${c1.maxQuatDelta.toExponential(3)} | ${c2.maxPosDrift.toExponential(3)} | ${c2.maxQuatDrift.toExponential(3)} |`,
      )
    }
  }

  lines.push(
    '',
    '## 二、Check 3：0% / 25% / 50% / 75% / 100% 热点投影误差与 HUD 避让',
    '',
    '| 展品 | 通道 | 采样点总计 | 最大投影误差 (px) | 平均投影误差 (px) | 标签重叠数 | HUD 遮挡碰撞数 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
  )

  for (const exhibit of EXHIBITS) {
    const c3 = report.exhibits[exhibit.slug]?.check3CalloutProjection
    if (!c3) continue
    lines.push(
      `| ${exhibit.name} | \`${c3.channelId}\` | ${c3.totalSamples} | ${c3.maxAnchorErrorPx} | ${c3.meanAnchorErrorPx} | ${c3.labelOverlapCount} | ${c3.hudCollisionCount} |`,
    )
  }

  lines.push(
    '',
    '## 三、Check 4：播放中旋转、缩放与键盘操作，主动暂停及继续',
    '',
    '| 展品 | 通道 | 拖动前 | 操作后 | 主动暂停 | 继续缩放后 400ms 漂移 | 点击「继续」后进度 | 恢复推进 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |',
  )

  for (const exhibit of EXHIBITS) {
    const c4 = report.exhibits[exhibit.slug]?.check4DragTakeover
    if (!c4) continue
    lines.push(
      `| ${exhibit.name} | \`${c4.channelId}\` | ${c4.beforeDrag} | ${c4.afterDrag} | ${c4.frozenProgress} | ${c4.driftAfterPause} | ${c4.resumedProgress} | ${c4.resumeObserved ? '是' : '否'} |`,
    )
  }

  lines.push(
    '',
    '## 四、跨展品复用渲染器与应用就绪时间',
    '',
    '拖动时统计浏览器 requestAnimationFrame 回调频率，实际呈现帧率需单独测量。',
    '',
    '| 步骤 | 展品 | 就绪耗时 (ms) | 同 Canvas / Renderer | 渲染后端 | 拖动回调频率 (Hz) | JS 堆内存 (MiB) |',
    '| --- | --- | ---: | --- | --- | ---: | ---: |',
  )

  for (const step of report.check5CrossProduct) {
    const heapMiB =
      step.orbitDragPerf.usedJSHeapSize !== null
        ? (step.orbitDragPerf.usedJSHeapSize / (1024 * 1024)).toFixed(1)
        : 'N/A'
    lines.push(
      `| ${step.step} | \`${step.slug}\` | ${step.readyMs} | ${step.sameCanvas && step.sameRenderer ? '是' : '否'} | ${label} | ${step.orbitDragPerf.fps} (${step.orbitDragPerf.frames} 次) | ${heapMiB} |`,
    )
  }

  await writeFile(`${outDir}/thesis-acceptance-summary.md`, lines.join('\n') + '\n')
  console.log(JSON.stringify({ passed: report.passed, errors: report.errors, outDir }, null, 2))
}
