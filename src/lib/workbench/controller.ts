import { gsap } from 'gsap'
import { Vector2, Vector3, Spherical, Raycaster, type PerspectiveCamera, type Scene } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { SceneAdapter, HotspotHit } from './adapter'
import type { WorkbenchRenderer } from './rendering/rendererTypes'
import type { RefinementChange } from './rendering/refinementTypes'
import { loadAdapter } from './loadAdapter'
import { ResourceSlot } from './resourceSlot'
import { parseProduct } from './api'
import type { LoadPhase } from './assetBundle'
import type { SceneCommand, Vec3, WorkbenchProduct } from './types'
import type { MotionCommand, MotionStatus } from './types'
import { progressActions } from './motionConfig'
import { createMotionPlayback, type MotionFeedback } from './motionPlayback'
import { structureReveal, type PlaceCallout } from './calloutProjection'
import type { ShowcaseMoodUpdate, StudioMoodUpdate } from './studio/mood'
import { carPaintChoice } from './carPaintStudies'
import { computeSphericalArc, sampleSphericalArc } from './cameraMotion'
import { followCarPart } from './carPartFocus'
import { createCarOverview } from './carOverview'
import { createKeyPlayback } from './typewriterMechanism/playback'
import { createHoverPicker } from './hoverPick'

export function createStageController(
  renderer: WorkbenchRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  invalidate: () => void,
  manual: (reason?: 'camera') => void,
  focus: (id: string, layerId?: string) => void,
  feedback: MotionFeedback = () => {},
  checkpoint: () => Record<string, MotionStatus> = () => ({}),
  options: {
    allowPan?: boolean
    immersive?: boolean
    changed?: (kind: RefinementChange) => void
    interaction?: (active: boolean) => void
  } = {},
) {
  let disposed = false
  const dirty = (kind: RefinementChange) => {
    if (disposed) return
    options.changed?.(kind)
    invalidate()
  }
  const slot = new ResourceSlot<SceneAdapter>()
  const baseEnvironment = scene.environment
  let interactive = false
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enabled = false
  controls.enablePan = Boolean(options.allowPan)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.autoRotate = false
  controls.autoRotateSpeed = 0.65
  controls.maxPolarAngle = Math.PI * 0.49
  let adapter: SceneAdapter | undefined, product: WorkbenchProduct | undefined
  let cameraTween:
    | { animation: gsap.core.Tween; overview: boolean; arc: ReturnType<typeof computeSphericalArc> }
    | undefined
  let partFocus: ReturnType<typeof followCarPart>
  let overview: ReturnType<typeof createCarOverview>
  let overviewActive = false
  let progress: ReturnType<typeof createMotionPlayback> | undefined
  let focusedPart: string | undefined
  const motion = new Set<gsap.core.Animation>()
  const keyStrikes = new WeakSet<gsap.core.Animation>()
  const destination = new Vector3(),
    point = new Vector3(),
    projected = new Vector3(),
    prevPos = new Vector3(),
    prevTarget = new Vector3()
  const pointer = new Vector2(),
    raycaster = new Raycaster()
  const orbit = new Spherical()
  let downX = 0,
    downY = 0,
    active = true
  let interacting = false
  let suppressControlsChange = false
  const heldPointers = new Map<number, string>()
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  function stopCamera() {
    cameraTween?.animation.kill()
    cameraTween = undefined
  }
  function syncControlsImmediate() {
    const wasDamping = controls.enableDamping
    const wasAutoRotate = controls.autoRotate
    suppressControlsChange = true
    controls.enableDamping = false
    controls.autoRotate = false
    try {
      controls.update()
    } finally {
      controls.enableDamping = wasDamping
      controls.autoRotate = wasAutoRotate
      suppressControlsChange = false
    }
  }
  function pickHotspotAt(clientX: number, clientY: number): HotspotHit | undefined {
    if (!adapter || !product) return undefined
    const rect = renderer.domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return undefined
    pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      (-(clientY - rect.top) / rect.height) * 2 + 1,
    )
    camera.updateMatrixWorld()
    raycaster.setFromCamera(pointer, camera)
    if (adapter.pickHotspot) return adapter.pickHotspot(raycaster, product.presentation.hotspots)
    const hit = raycaster.intersectObject(adapter.root, true)[0]
    let object = hit && (adapter.nodeForHit?.(hit.object, hit.instanceId) ?? hit.object)
    while (object && object !== adapter.root) {
      const hotspot = product.presentation.hotspots.find((h) => h.node === object!.name)
      if (hotspot) return hotspot
      object = object.parent ?? undefined
    }
    return undefined
  }
  const hoverPicker = createHoverPicker({
    domElement: renderer.domElement,
    canPick: () =>
      !disposed &&
      active &&
      interactive &&
      controls.enabled &&
      !interacting &&
      Boolean(adapter) &&
      Boolean(product),
    pick: pickHotspotAt,
  })
  function takeover() {
    if (!active || !controls.enabled) return
    hoverPicker.clear()
    interacting = true
    options.interaction?.(true)
    dirty('camera')
    stopCamera()
    manual('camera')
  }
  // OrbitControls sends an event; Tres invalidate accepts a frame count. Forward
  // no arguments so a change at an idle frame cannot poison that count with NaN.
  const changed = () => {
    if (!suppressControlsChange) dirty('camera')
  }
  function endInteraction() {
    if (!interacting) return
    interacting = false
    options.interaction?.(false)
  }
  function cancelInteraction() {
    // Disabling OrbitControls does not clear its captured pointer IDs. Send the
    // normal cancellation event so a new product cannot inherit an old drag.
    for (const [pointerId, pointerType] of heldPointers)
      renderer.domElement.dispatchEvent(
        new PointerEvent('pointercancel', { pointerId, pointerType }),
      )
    heldPointers.clear()
    endInteraction()
  }
  function forgetPointer(event: PointerEvent) {
    heldPointers.delete(event.pointerId)
    if (heldPointers.size === 0) endInteraction()
  }
  controls.addEventListener('start', takeover)
  controls.addEventListener('end', endInteraction)
  controls.addEventListener('change', changed)
  function move(
    position: Vec3,
    target: Vec3,
    mode: 'instant' | 'overview' | 'animate' = 'animate',
  ) {
    if (disposed) return
    stopCamera()
    // OrbitControls applies any remaining drag delta once when damping is
    // disabled. Consume it on the old pose before setting a new view.
    prevPos.copy(camera.position)
    prevTarget.copy(controls.target)
    syncControlsImmediate()
    camera.position.copy(prevPos)
    controls.target.copy(prevTarget)
    camera.lookAt(controls.target)
    if (mode === 'instant' || reduced()) {
      camera.position.set(position[0], position[1], position[2])
      controls.target.set(target[0], target[1], target[2])
      syncControlsImmediate()
      dirty('camera-cut')
      return
    }
    const arc = computeSphericalArc(
      camera.position,
      controls.target,
      position,
      target,
      controls.maxPolarAngle,
    )
    const state = { t: 0 }
    const tween = gsap.to(state, {
      t: 1,
      duration: 0.7,
      ease: 'power3.out',
      onUpdate: () => {
        sampleSphericalArc(arc, state.t, camera.position, controls.target)
        syncControlsImmediate()
        dirty('camera')
      },
      onComplete: () => {
        if (cameraTween?.animation === tween) cameraTween = undefined
      },
      onInterrupt: () => {
        if (cameraTween?.animation === tween) cameraTween = undefined
      },
    })
    cameraTween = { animation: tween, arc, overview: mode === 'overview' }
  }
  const keyboard = createKeyPlayback(() => dirty('pose'), reduced)
  function animate(values: Record<string, number>, pulse = false) {
    if (!adapter) return
    const current = adapter
    const jump = reduced()
    // Actions blend independently; only the same pose channels replace each other.
    const tween = gsap.to(current.pose, {
      paused: true,
      ...values,
      duration: jump ? 0 : pulse ? 0.18 : 0.55,
      repeat: pulse && !jump ? 1 : 0,
      yoyo: pulse && !jump,
      overwrite: 'auto',
      ease: pulse ? 'power1.inOut' : 'power3.out',
      onUpdate: () => {
        current.apply()
        dirty(jump ? 'pose-jump' : 'pose')
      },
      onComplete: () => {
        motion.delete(tween)
        if (pulse) {
          for (const id of Object.keys(values)) current.pose[id] = 0
          current.apply()
          dirty(jump ? 'pose-jump' : 'pose')
        }
      },
      onInterrupt: () => motion.delete(tween),
    })
    motion.add(tween)
    if (active) tween.play()
  }
  function strikeKey(channel: string) {
    if (disposed || !active || !interactive || !adapter || !channel) return
    if (adapter.escapement) return keyboard.enqueue(adapter, channel)
    if (reduced()) return
    const current = adapter
    current.pose[channel] = 0
    const tween = gsap.to(current.pose, {
      paused: true,
      [channel]: 1,
      duration: 0.085,
      repeat: 1,
      yoyo: true,
      overwrite: 'auto',
      ease: 'power2.out',
      onUpdate: () => {
        current.apply()
        dirty('pose')
      },
      onComplete: () => {
        motion.delete(tween)
        current.pose[channel] = 0
        current.apply()
        dirty('pose')
      },
      onInterrupt: () => {
        motion.delete(tween)
        current.pose[channel] = 0
        if (current === adapter) {
          current.apply()
          dirty('pose')
        }
      },
    })
    keyStrikes.add(tween)
    motion.add(tween)
    if (active) tween.play()
  }
  function pauseMotion() {
    keyboard.clear()
    // A keystroke is momentary. Finish its release through onInterrupt so
    // hiding the viewer cannot leave a key pressed or replay it on return.
    for (const tween of motion) {
      if (keyStrikes.has(tween)) tween.kill()
      else tween.pause()
    }
  }
  function unload() {
    keyboard.clear()
    controls.enabled = false
    controls.autoRotate = false
    hoverPicker.clear()
    cancelInteraction()
    stopCamera()
    progress?.dispose()
    progress = undefined
    overview = undefined
    partFocus = undefined
    motion.forEach((t) => t.kill())
    motion.clear()
    scene.environment = baseEnvironment
    delete scene.userData.traceBackground
    slot.clear()
    interactive = false
    focusedPart = undefined
    adapter = undefined
    product = undefined
    controls.enabled = false
  }
  async function load(
    value: WorkbenchProduct,
    phase: (p: LoadPhase) => void,
    renderSearch?: string,
  ) {
    if (disposed) return
    unload()
    const snapshot = parseProduct(value)
    const loaded = await slot.load((signal) =>
      loadAdapter(snapshot, renderer, signal, phase, renderSearch),
    )
    if (!loaded) return
    product = snapshot
    adapter = loaded
    scene.add(loaded.root)
    loaded.attach?.(scene, renderer, camera)
    const saved = checkpoint()
    overviewActive = true
    overview = options.immersive
      ? createCarOverview(snapshot.presentation, saved['explore-parts']?.progress ?? 0)
      : undefined
    progress = createMotionPlayback(
      loaded,
      progressActions(snapshot.presentation),
      (kind) => {
        if (partFocus?.advance(camera.position, controls.target, cameraTween?.arc)) {
          camera.lookAt(controls.target)
          dirty(kind === 'pose' ? 'camera' : 'camera-cut')
        }
        if (
          overview?.advance(
            loaded.pose['explore-parts'] ?? 0,
            camera.position,
            controls.target,
            overviewActive && !cameraTween && !focusedPart,
            cameraTween?.overview ? cameraTween.arc : undefined,
          )
        ) {
          camera.lookAt(controls.target)
          dirty(kind === 'pose' ? 'camera' : 'camera-cut')
        }
        dirty(kind)
      },
      feedback,
      reduced,
      saved,
    )
    scene.environment = loaded.environment ?? baseEnvironment
    scene.userData.traceBackground = loaded.traceBackground
    dirty('all')
    controls.minDistance = snapshot.presentation.camera.minDistance
    controls.maxDistance = snapshot.presentation.camera.maxDistance
    move(snapshot.presentation.camera.position, snapshot.presentation.camera.target, 'instant')
    return loaded
  }
  function command(value: SceneCommand) {
    if (!active || !interactive || !adapter || !product) return
    if (value.kind === 'view' || value.kind === 'focus') hoverPicker.clear()
    if (value.kind === 'view') {
      controls.autoRotate = false
      focusedPart = undefined
      partFocus = undefined
      adapter.select?.()
      dirty('materials')
      const view = product.presentation.views.find((v) => v.id === value.id)
      if (view) {
        overviewActive = view.id === 'perspective'
        if (overviewActive && overview) {
          const pose = overview.current() ?? view
          move(pose.position, pose.target, 'overview')
        } else move(view.position, view.target)
      }
    } else if (value.kind === 'focus') {
      const hotspot = product.presentation.hotspots.find((h) => h.id === value.id)
      if (hotspot && adapter.point(hotspot.node, point, hotspot.anchor)) {
        controls.autoRotate = false
        overviewActive = false
        focusedPart = hotspot.id
        if (value.scope) adapter.select?.(hotspot.node, value.scope)
        else adapter.select?.(hotspot.node)
        partFocus = options.immersive
          ? followCarPart(adapter, camera, hotspot, value.scope)
          : undefined
        dirty('materials')
        if (partFocus) {
          destination.copy(partFocus.eye)
          point.copy(partFocus.center)
        } else if (!adapter.focusPosition?.(hotspot.node, point, destination))
          destination.fromArray(hotspot.cameraOffset).add(point)
        move(destination.toArray() as Vec3, point.toArray() as Vec3)
      }
    } else if (value.kind === 'orbit') {
      stopCamera()
      destination.copy(camera.position).sub(controls.target)
      orbit.setFromVector3(destination)
      if (value.axis === 'horizontal') orbit.theta += (value.direction ?? 1) * 0.12
      else
        orbit.phi = Math.min(
          controls.maxPolarAngle,
          Math.max(0.05, orbit.phi + (value.direction ?? 1) * 0.1),
        )
      destination.setFromSpherical(orbit)
      camera.position.copy(controls.target).add(destination)
      syncControlsImmediate()
      dirty('camera-cut')
    } else if (value.kind === 'zoom') {
      stopCamera()
      destination.copy(camera.position).sub(controls.target)
      destination.setLength(
        Math.min(
          controls.maxDistance,
          Math.max(
            controls.minDistance,
            destination.length() * (value.direction === 1 ? 0.82 : 1.22),
          ),
        ),
      )
      camera.position.copy(controls.target).add(destination)
      syncControlsImmediate()
      dirty('camera-cut')
    }
  }
  function down(event: PointerEvent) {
    if (controls.enabled) heldPointers.set(event.pointerId, event.pointerType)
    if (interactive) dirty('camera')
    downX = event.clientX
    downY = event.clientY
  }
  function up(event: PointerEvent) {
    if (
      event.button !== 0 ||
      !adapter ||
      !product ||
      !controls.enabled ||
      Math.hypot(event.clientX - downX, event.clientY - downY) > 5
    )
      return
    const hotspot = pickHotspotAt(event.clientX, event.clientY)
    if (hotspot?.layerId) focus(hotspot.id, hotspot.layerId)
    else if (hotspot) focus(hotspot.id)
  }
  renderer.domElement.addEventListener('pointerdown', down)
  renderer.domElement.addEventListener('pointerup', up)
  renderer.domElement.ownerDocument.addEventListener('pointerup', forgetPointer)
  renderer.domElement.addEventListener('pointercancel', forgetPointer)
  return {
    load,
    unload,
    cancelLoading() {
      slot.cancelPending()
      interactive = false
      controls.enabled = false
      hoverPicker.clear()
      cancelInteraction()
      stopCamera()
      progress?.pauseAll()
      pauseMotion()
    },
    command,
    setAutoRotate(enabled: boolean) {
      if (disposed) return
      const next = Boolean(enabled) && !reduced()
      controls.autoRotate = next
      if (next) {
        stopCamera()
        dirty('camera')
      }
    },
    beforeRender() {
      if (disposed) return
      if (active && interactive && !cameraTween) {
        controls.enableDamping = !reduced()
        prevPos.copy(camera.position)
        prevTarget.copy(controls.target)
        suppressControlsChange = true
        try {
          controls.update()
        } finally {
          suppressControlsChange = false
        }
        if (
          controls.autoRotate ||
          camera.position.distanceToSquared(prevPos) > 1e-10 ||
          controls.target.distanceToSquared(prevTarget) > 1e-10
        )
          dirty('camera')
      }
      adapter?.beforeRender?.()
    },
    async prepare(signal?: AbortSignal) {
      signal?.throwIfAborted()
      const current = adapter
      if (disposed || !current) throw new Error('No current model to prepare')
      await current.prepare?.(signal)
      signal?.throwIfAborted()
      if (disposed || current !== adapter) throw new Error('Model preparation was superseded')
    },
    setStudioMood: (update: StudioMoodUpdate) => adapter?.setStudioMood?.(update),
    setShowcaseMood: (update: ShowcaseMoodUpdate) => adapter?.setShowcaseMood?.(update),
    hasKeyboardStrike: () => Boolean(adapter?.hasKeyboardStrike),
    enableInteraction() {
      if (disposed) return
      interactive = true
      controls.enabled = active && Boolean(adapter)
    },
    stopCamera,
    restoreCamera(pose: { position: Vec3; target: Vec3 }) {
      overviewActive = false
      move(pose.position, pose.target, 'instant')
    },
    snapshotCamera(allowInactive = false) {
      if ((!active && !allowInactive) || !interactive || !adapter || !product) return
      stopCamera()
      progress?.pauseAll()
      manual()
      pauseMotion()
      return {
        position: camera.position.toArray() as Vec3,
        target: controls.target.toArray() as Vec3,
      }
    },
    restoreSelection(id?: string, scope?: string) {
      if (!adapter || !product) return
      const hotspot = product.presentation.hotspots.find((item) => item.id === id)
      focusedPart = hotspot?.id
      if (hotspot && scope) adapter.select?.(hotspot.node, scope)
      else adapter.select?.(hotspot?.node)
      partFocus =
        hotspot && options.immersive ? followCarPart(adapter, camera, hotspot, scope) : undefined
      dirty('materials')
    },
    motionCommand(command: MotionCommand) {
      if (!active || !interactive) return
      progress?.command(command)
    },
    resetMotion() {
      if (!active || !interactive) return
      keyboard.clear()
      motion.forEach((t) => t.kill())
      motion.clear()
      progress?.reset()
      if (adapter && product) {
        for (const action of product.presentation.actions) adapter.pose[action.id] = 0
        for (const key of Object.keys(adapter.pose)) {
          if (key.startsWith('__strike_')) adapter.pose[key] = 0
        }
        adapter.apply()
        dirty('pose-jump')
      }
    },
    sync(finishId: string, exploded: boolean, actions: Record<string, number>, instant = false) {
      if (!adapter || !product) return
      const color = product.presentation.finishes.find((f) => f.id === finishId)?.color
      const paint = carPaintChoice(finishId)
      if (paint && adapter.setPaintStudy?.(paint)) dirty('materials')
      else if (color) {
        adapter.setFinish(color)
        dirty('materials')
      }
      const values: Record<string, number> = {
        explosion: product.presentation.structureActionId ? 0 : exploded ? 1 : 0,
      }
      for (const action of product.presentation.actions)
        if (action.kind === 'toggle') values[action.id] = actions[action.id] ?? 0
      if (instant) {
        Object.assign(adapter.pose, values)
        adapter.apply()
        dirty('pose-jump')
      } else animate(values)
    },
    hasCarPaintStudies() {
      return adapter?.root.userData.carPaintChoices === true
    },
    pulse(id: string) {
      if (
        active &&
        interactive &&
        adapter &&
        product?.presentation.actions.some((a) => a.id === id && a.kind === 'pulse')
      ) {
        if (
          adapter.escapement &&
          product.presentation.actions.some(
            (a) => a.id === id && a.behavior?.type === 'typewriter-strike',
          )
        )
          keyboard.enqueue(adapter, id)
        else animate({ [id]: 1 }, true)
      }
    },
    strikeKey,
    project(width: number, height: number, place: PlaceCallout, selectedPart?: string) {
      if (!adapter || !product) return
      const reveal = structureReveal(product.presentation, adapter.pose)
      for (const hotspot of product.presentation.hotspots) {
        if (hotspot.marker === false && hotspot.id !== (selectedPart ?? focusedPart)) continue
        if (!adapter.point(hotspot.node, point, hotspot.anchor)) {
          place(hotspot.id, 0, 0, false, reveal)
          continue
        }
        projected.copy(point).project(camera)
        const x = (projected.x * 0.5 + 0.5) * width,
          y = (-projected.y * 0.5 + 0.5) * height
        place(
          hotspot.id,
          x,
          y,
          projected.z > -1 &&
            projected.z < 1 &&
            x >= 16 &&
            x <= width - 16 &&
            y >= 16 &&
            y <= height - 16,
          reveal,
        )
      }
    },
    setActive(value: boolean) {
      if (disposed) return
      if (!value) {
        controls.enabled = false
        hoverPicker.clear()
        cancelInteraction()
      }
      active = value
      controls.enabled = value && interactive && Boolean(adapter)
      if (!value) {
        stopCamera()
        pauseMotion()
        progress?.pauseAll()
      }
      if (value) invalidate()
    },
    dispose() {
      if (disposed) return
      disposed = true
      hoverPicker.dispose()
      unload()
      controls.removeEventListener('start', takeover)
      controls.removeEventListener('end', endInteraction)
      controls.removeEventListener('change', changed)
      controls.dispose()
      renderer.domElement.removeEventListener('pointerdown', down)
      renderer.domElement.removeEventListener('pointerup', up)
      renderer.domElement.ownerDocument.removeEventListener('pointerup', forgetPointer)
      renderer.domElement.removeEventListener('pointercancel', forgetPointer)
    },
  }
}
