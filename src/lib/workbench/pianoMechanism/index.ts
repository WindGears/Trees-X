import {
  Box3,
  Matrix4,
  Vector3,
  Group,
  Mesh,
  type Object3D,
  type Raycaster,
  type Intersection,
} from 'three'
import type { SceneAdapter } from '../adapter'
import { createHighlightOverlay, type HighlightEntry } from '../highlightOverlay'
import type { PianoPart } from '../pianoRig'
import type { Hotspot, Vec3 } from '../types'
import { isSustainPart, pedalStart, pedalEnd } from '../pianoCandidate'
import { atlas } from './atlas'
import { bearingSection } from './frame'
import { buildKit, type Kit } from './kit'
import { sequence } from './sequence'

export function bindPianoStudy(
  base: SceneAdapter,
  model: Group,
  parts: readonly PianoPart[],
  channel: string,
) {
  const kit = buildKit(parts, base.nodes)
  try {
    const motion = sequence(kit)
    const board = atlas(kit)
    return mount(base, model, kit, channel, motion, board)
  } catch (error) {
    kit.dispose()
    throw error
  }
}

function mount(
  base: SceneAdapter,
  model: Group,
  kit: Kit,
  channel: string,
  motion: ReturnType<typeof sequence>,
  board: ReturnType<typeof atlas>,
) {
  const { root, nodes } = base
  const pieces = new Map(kit.bodies.map((b) => [b.name, b]))
  const highlights = createHighlightOverlay()
  const drawn = kit.bodies.map((b) => [...b.meshes, ...board.catalog[b.i]!])
  const bounds = new Box3(),
    box = new Box3(),
    relative = new Matrix4()
  const overlays: HighlightEntry[] = []
  const hits: Intersection[] = []
  const selected: number[] = []
  let section: Mesh | undefined
  function clearSection() {
    section?.removeFromParent()
    section?.geometry.dispose()
    section = undefined
  }
  let focus: number | undefined,
    active: number | undefined,
    solo = false,
    chain = false,
    pedal = false,
    disposed = false
  root.remove(model)
  const program = new Group()
  program.name = 'piano-study'
  program.add(kit.group, board.table)
  nodes.set(program.name, program)
  root.add(program, highlights.group)
  for (const b of kit.bodies) nodes.set(b.name, b.root)
  Object.assign(root.userData, {
    adapter: 'piano-v1',
    parts: kit.bodies.length,
    pianoMechanism: 'grand-action-1',
    sourceTriangles: root.userData.triangles,
    triangles: kit.triangles * 2,
    partTriangles: kit.triangles,
  })
  function shown(m: Mesh) {
    return m.visible && (m.parent === board.table ? board.table.visible : kit.group.visible)
  }
  function accumulate(i: number, out: Box3, frame?: Matrix4) {
    const list = drawn[i]!
    for (let j = 0; j < list.length; j++) {
      const m = list[j]!
      if (!shown(m) || !m.geometry.boundingBox) continue
      out.union(
        box
          .copy(m.geometry.boundingBox)
          .applyMatrix4(frame ? relative.multiplyMatrices(frame, m.matrixWorld) : m.matrixWorld),
      )
    }
  }
  function apply() {
    if (disposed) return
    const time = (base.pose[channel] ?? 0) * 7
    // A single pitch is inspected in assembly coordinates. The assembly
    // sequence keeps its progress, including during an explicit solo inspection.
    const t = pedal
      ? Math.min(pedalEnd, Math.max(pedalStart, time))
      : chain
        ? Math.min(1.46, time)
        : time
    motion.apply(t, active)
    board.apply(solo ? 0 : t)
    base.apply()
    if (focus !== undefined && overlays.length) {
      for (let j = 0; j < overlays.length; j++) overlays[j]!.visible = shown(drawn[focus]![j]!)
      highlights.sync()
    }
  }
  function select(name?: string, scope?: string) {
    clearSection()
    highlights.clear()
    overlays.length = 0
    const part = name ? pieces.get(name) : undefined
    focus = part?.i
    const address = part && kit.registration.used.get(part.i)
    chain = !!address && scope === 'linkage'
    pedal = !!part && isSustainPart(part.name) && scope === 'linkage'
    const isolated = !!part && (scope === 'assembly' || chain || pedal)
    active = isolated ? address?.note.i : undefined
    root.userData.pianoInspection = isolated
    selected.length = 0
    const kept = new Set<number>()
    if (chain && address) {
      section = new Mesh(bearingSection(address.note, motion.necks[address.note.i]!), kit.surface)
      section.name = 'piano-bearing-section'
      section.userData.traceExclude = true
      section.castShadow = section.receiveShadow = true
      program.add(section)
      for (const [key, i] of Object.entries(address.note.slot)) {
        if (i === undefined) continue
        kept.add(i)
        // Centre on the mechanism. Long wires continue to their actual ends.
        if (key !== 'strings' && key !== 'tuning') selected.push(i)
      }
    } else if (pedal) {
      for (const id of [814, 718, 758, 717, 118, 34]) kept.add(id)
      for (const n of kit.registration.notes) {
        const { under, damper, strings } = n.slot
        if (under === undefined || damper === undefined) continue
        kept.add(under)
        kept.add(damper)
        kept.add(strings)
      }
      for (const id of kept)
        if (kit.registration.used.get(id)?.field !== 'strings') selected.push(id)
    } else if (part) {
      selected.push(part.i)
      kept.add(part.i)
    }
    if (solo || isolated) {
      for (const b of kit.bodies) {
        const visible = !isolated || kept.has(b.i)
        for (const m of drawn[b.i]!) m.visible = visible
      }
    }
    solo = isolated
    apply()
    if (!part || solo) return
    for (const m of drawn[part.i]!)
      overlays.push({ geometry: m.geometry, matrixWorld: m.matrixWorld, visible: shown(m) })
    highlights.setMeshes(overlays)
  }
  function selectionBounds(out: Box3, frame?: Matrix4) {
    out.makeEmpty()
    for (let j = 0; j < selected.length; j++) accumulate(selected[j]!, out, frame)
    if (section && section.geometry.boundingBox)
      out.union(
        box
          .copy(section.geometry.boundingBox)
          .applyMatrix4(
            frame ? relative.multiplyMatrices(frame, section.matrixWorld) : section.matrixWorld,
          ),
      )
    return !out.isEmpty()
  }
  function point(name: string, out: Vector3, anchor?: Vec3) {
    const b = pieces.get(name)
    if (!b || anchor) return base.point(name, out, anchor)
    accumulate(b.i, bounds.makeEmpty())
    if (!bounds.isEmpty()) return bounds.getCenter(out)
    // The controller asks for a target before replacing the current solo.
    // Hidden parts stay excluded from hit testing, but can be focused by ID.
    if (solo) return out.copy(b.center).applyMatrix4(b.root.matrixWorld)
  }
  function nodeForHit(o: Object3D) {
    const part = o.userData.pianoPart
    return typeof part === 'string' ? nodes.get(part) : o
  }
  function pickHotspot(ray: Raycaster, hotspots: readonly Hotspot[]) {
    let distance = Infinity,
      nearest: Hotspot | undefined
    for (let i = 0; i < hotspots.length; i++) {
      const entry = hotspots[i]!,
        id = pieces.get(entry.node)?.i
      if (id === undefined) continue
      const list = drawn[id]!
      for (let j = 0; j < list.length; j++) {
        const mesh = list[j]!,
          b = mesh.geometry.boundingBox
        if (
          !shown(mesh) ||
          !b ||
          !ray.ray.intersectsBox(box.copy(b).applyMatrix4(mesh.matrixWorld))
        )
          continue
        hits.length = 0
        ray.intersectObject(mesh, false, hits)
        if (hits[0] && hits[0].distance < distance) {
          distance = hits[0].distance
          nearest = entry
        }
      }
    }
    hits.length = 0
    return nearest
  }
  apply()
  return {
    ...base,
    apply,
    select,
    selectionBounds,
    point,
    nodeForHit,
    pickHotspot,
    dispose() {
      if (disposed) return
      disposed = true
      clearSection()
      highlights.dispose()
      overlays.length = 0
      hits.length = 0
      pieces.clear()
      drawn.length = 0
      board.dispose()
      kit.dispose()
      program.clear()
      base.dispose()
    },
  }
}
