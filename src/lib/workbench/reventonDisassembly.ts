import { Box3, Group, Mesh, Quaternion, Vector3, type Object3D } from 'three'
import { progressActions } from './motionConfig'
import { clampProgress } from './motionPose'
import { lampPairs as legacyLampPairs } from './reventonGeometryMap'
import { partitionCar } from './reventonPartition'
import { assemblyLayers, assemblyWindows } from './reventonLayers'
import type { MotionTrack, ProductPresentation, Vec3 } from './types'

export type ReventonPartId =
  | 'ReventonPart__front_hood'
  | 'ReventonPart__front_bumper'
  | 'ReventonPart__rear_bumper'
  | 'ReventonPart__rear_diffuser'
  | 'ReventonPart__side_skirt_left'
  | 'ReventonPart__side_skirt_right'
  | 'ReventonPart__headlight_left'
  | 'ReventonPart__headlight_right'
  | 'ReventonPart__taillight_left'
  | 'ReventonPart__taillight_right'
  | 'ReventonPart__intake_left'
  | 'ReventonPart__intake_right'
  | 'ReventonPart__windshield'
  | 'ReventonPart__quarter_window_left'
  | 'ReventonPart__quarter_window_right'
  | 'ReventonPart__engine_shroud_left'
  | 'ReventonPart__engine_shroud_right'
  | 'ReventonPart__v12_intake'
  | 'ReventonPart__v12_block'
  | 'ReventonPart__v12_plumbing'
  | 'ReventonPart__seat_left'
  | 'ReventonPart__seat_right'
  | 'ReventonPart__steering_cluster'
  | 'ReventonPart__cockpit_console'
  | 'ReventonPart__front_bay'
  | 'ReventonPart__fuel_cap'
  | 'ReventonPart__radiator_left'
  | 'ReventonPart__radiator_right'
  | 'ReventonPart__suspension_front_left'
  | 'ReventonPart__suspension_front_right'
  | 'ReventonPart__suspension_rear_left'
  | 'ReventonPart__suspension_rear_right'

interface PartMotionSpec {
  readonly range: readonly [number, number]
  readonly offset: Vec3
  readonly liftRange?: readonly [number, number]
  readonly liftOffset?: Vec3
  readonly pivot?: Vec3
  readonly rotateX?: number
  readonly seat?: -1 | 1
}

// Global poses are drawn from rest. In the GLB, +X points toward the right
// wheels, -Z toward the nose. The three rear tiers and the front tray use
// actual mesh heights, including the highest fittings and lowest seams.
const PART_MOTIONS: Readonly<Record<ReventonPartId, PartMotionSpec>> = {
  ReventonPart__front_hood: {
    range: [0, 0.27],
    offset: [0, 0.99, -0.52],
    pivot: [0, 0.745, -1.75],
    rotateX: 0.15,
  },
  ReventonPart__front_bumper: { range: [0.01, 0.23], offset: [0, 0, -1.18] },
  ReventonPart__rear_bumper: { range: [0.01, 0.24], offset: [0, 0.025, 1.12] },
  ReventonPart__rear_diffuser: { range: [0, 0.21], offset: [0, 0.02, 1.72] },
  ReventonPart__side_skirt_left: { range: [0.07, 0.32], offset: [-0.94, -0.04, 0] },
  ReventonPart__side_skirt_right: { range: [0.07, 0.32], offset: [0.94, -0.04, 0] },
  ReventonPart__headlight_left: { range: [0.12, 0.32], offset: [-0.43, 0.27, -0.5] },
  ReventonPart__headlight_right: { range: [0.12, 0.32], offset: [0.43, 0.27, -0.5] },
  ReventonPart__taillight_left: { range: [0.12, 0.32], offset: [-0.45, 0.32, 0.195] },
  ReventonPart__taillight_right: { range: [0.12, 0.32], offset: [0.45, 0.32, 0.195] },
  ReventonPart__front_bay: { range: [0.22, 0.41], offset: [0, 0.56, -0.39] },
  ReventonPart__radiator_left: { range: [0.22, 0.41], offset: [-0.17, 0.05, 0.5] },
  ReventonPart__radiator_right: { range: [0.22, 0.41], offset: [0.17, 0.05, 0.5] },
  ReventonPart__intake_left: { range: [0.18, 0.43], offset: [-0.86, 0.82, 0.2] },
  ReventonPart__intake_right: { range: [0.18, 0.43], offset: [0.86, 0.82, 0.2] },
  ReventonPart__fuel_cap: {
    range: [0.18, 0.43],
    offset: [0.86, 0.82, 0.2],
    liftRange: [0.43, 0.58],
    liftOffset: [0.42, 0.31, 0],
  },
  ReventonPart__quarter_window_left: { range: [0.22, 0.47], offset: [-0.56, 0.8, -0.16] },
  ReventonPart__quarter_window_right: { range: [0.22, 0.47], offset: [0.56, 0.8, -0.16] },
  ReventonPart__windshield: { range: [0.12, 0.38], offset: [0, 1.01, -0.4] },
  ReventonPart__suspension_front_left: { range: [0.46, 0.64], offset: [-0.28, 0, 0] },
  ReventonPart__suspension_front_right: { range: [0.46, 0.64], offset: [0.28, 0, 0] },
  ReventonPart__suspension_rear_left: { range: [0.46, 0.64], offset: [-0.3, 0, 0] },
  ReventonPart__suspension_rear_right: { range: [0.46, 0.64], offset: [0.3, 0, 0] },
  ReventonPart__engine_shroud_left: { range: [0.43, 0.62], offset: [-0.68, 0.34, 0.12] },
  ReventonPart__engine_shroud_right: { range: [0.43, 0.62], offset: [0.68, 0.34, 0.12] },
  ReventonPart__v12_intake: { range: [0.51, 0.7], offset: [0, 1.126, 0] },
  ReventonPart__v12_block: { range: [0.6, 0.78], offset: [0, 0.79, 0] },
  ReventonPart__v12_plumbing: { range: [0.68, 0.82], offset: [0, 0.05, 0] },
  // Once the windscreen has cleared, carry the column and dashboard together.
  // Separate the panel forward only after both have left the cabin.
  ReventonPart__steering_cluster: { range: [0.39, 0.58], offset: [0, 0.6, -0.46] },
  ReventonPart__cockpit_console: {
    range: [0.39, 0.58],
    offset: [0, 0.6, -0.46],
    liftRange: [0.54, 0.7],
    liftOffset: [0, 0.05, -0.24],
  },
  ReventonPart__seat_left: seatTravel(-1),
  ReventonPart__seat_right: seatTravel(1),
}

function seatTravel(side: -1 | 1): PartMotionSpec {
  return {
    range: [0.65, 0.84],
    offset: [side * 0.91, 0, 0],
    pivot: [0, 0.574, -0.466],
    seat: side,
  }
}

// Tip the rigid seat off its mounts first. The narrowest part of the opening
// lies between its A and B pillars. Vary pitch and height by actual outward
// travel, then return upright outside the sill before the upholstery parts.
function seatPitch(p: number, side: -1 | 1, offset: Vector3): number {
  const x = Math.abs(offset.x)
  const tip = smoothstep(0.54, 0.655, p)
  const through = smoothstep(0.12, 0.26, x)
  const clear = smoothstep(0.34, 0.52, x)
  const upright = smoothstep(0.81, assemblyWindows.seat[0], p)
  const carry = tip * (1 - upright)
  offset.x -= side * 0.06 * tip * (1 - tip)
  offset.y = (0.207 + 0.011 * through + 0.062 * clear) * carry + 0.34 * upright
  offset.z = (-0.183 - 0.04 * through + 0.064 * clear) * carry - 0.04 * upright
  return (0.794 - 0.064 * through + 0.02 * clear) * carry
}

const WHEEL_GROUP_NAMES = [
  'Motion__Wheel_1_1',
  'Motion__Wheel_-1_1',
  'Motion__Wheel_1_-1',
  'Motion__Wheel_-1_-1',
] as const

/** Measure each layer only once in wheel-local space. The front tyres in
 * this asset are steered, so a world-X translation loses the hub centreline.
 * Leave a visible interval even for the oblique projected front wheels. */
function bindWheel(wheel: Object3D, bindings: ChildTranslationBinding[], track?: MotionTrack) {
  const tire = wheel.children.find((c) => /__(15411|15491)$/.test(c.name))
  if (!tire) return
  tire.updateMatrix()
  const sign = wheel.name.startsWith('Motion__Wheel_1_') ? 1 : -1
  const outward = new Vector3(1, 0, 0).transformDirection(tire.matrix)
  if (outward.x * sign < 0) outward.negate()
  if (outward.x * sign < 0.5) return
  const box = new Box3()
  const layers = assemblyLayers(wheel.name).map((layer) => {
    const members = wheel.children.filter(
      (c): c is Mesh => c instanceof Mesh && layer.matches.test(c.name),
    )
    const bounds = new Box3()
    for (const m of members) {
      m.updateMatrix()
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      if (m.geometry.boundingBox)
        bounds.union(box.copy(m.geometry.boundingBox).applyMatrix4(m.matrix))
    }
    const inner = sign > 0 ? bounds.min.x : -bounds.max.x
    return { members, inner, width: bounds.max.x - bounds.min.x }
  })
  if (layers.some((l) => !Number.isFinite(l.width))) return
  // The base rig takes the hub outward by 0.65. Fit all six layers in
  // approximately 1.9 model units, starting clear of the suspension.
  const width = layers.reduce((sum, layer) => sum + layer.width, 0)
  const gap = Math.max(0.125, Math.min(0.2, (1.9 - width) / (layers.length - 1)))
  let x = 0.51
  const distances = layers.map((layer) => {
    const distance = (x - layer.inner) / Math.abs(outward.x)
    x += layer.width + gap
    return distance
  })
  // Keep the stack rigid while the hub clears the arch. Follow the linear
  // parent track with the innermost layer's correction, then spread only
  // outwards. Otherwise the rotor and caliper overshoot and slide back.
  const innerTravel = Math.min(0, ...distances)
  const carry =
    track?.type === 'translate' && new Vector3(...track.offset).dot(outward) >= -innerTravel
      ? { delta: outward.clone().multiplyScalar(innerTravel), range: track.range }
      : undefined
  layers.forEach(({ members }, i) => {
    const distance = distances[i]! - (carry ? innerTravel : 0)
    const lag = (layers.length - 1 - i) * 0.012
    for (const node of members)
      bindings.push({
        node,
        restPosition: node.position.clone(),
        carry,
        delta: outward.clone().multiplyScalar(distance),
        range: [assemblyWindows.wheel[0] + lag, assemblyWindows.wheel[1] - i * 0.012],
      })
  })
}

const DOOR_EXTRA_RANGE: readonly [number, number] = [0.02, 0.32]
const DOOR_EXTRA_OFFSET_X = 1.0
const DOOR_EXTRA_OFFSET_Y = 0.37
const REAR_COVER_EXTRA_RANGE: readonly [number, number] = [0.02, 0.35]
const REAR_COVER_EXTRA_Y = 0.995
const REAR_COVER_EXTRA_Z = 0.05

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clampProgress((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function isPartNodeName(name: string): name is ReventonPartId {
  return Object.hasOwn(PART_MOTIONS, name)
}

interface PartBinding {
  readonly group: Group
  readonly spec: PartMotionSpec
  readonly restPosition: Vector3
  readonly restQuaternion: Quaternion
  readonly pivot: Vector3 | null
}

interface ChildTranslationBinding {
  readonly carry?: { delta: Vector3; range: readonly [number, number] }
  readonly node: Object3D
  readonly restPosition: Vector3
  readonly delta: Vector3
  readonly range: readonly [number, number]
}

export interface ReventonDisassemblyController {
  apply(pose: Readonly<Record<string, number>>, applyBase: () => void): void
  isPartNode(name: string): boolean
  dispose(): void
}

/**
 * Splits fixed and wheeled Reventon meshes into semantic sub-assemblies with zero-copy
 * borrowed attributes and drives the staged assembly motion across pose['explore-parts'].
 */
export function prepareReventonDisassembly(
  model: Group,
  presentation: ProductPresentation,
): ReventonDisassemblyController {
  const byName = new Map<string, Object3D>()
  model.traverse((node) => {
    if (node.name && !byName.has(node.name)) byName.set(node.name, node)
  })

  const restores: (() => void)[] = []
  const partGroups = new Map<ReventonPartId, Group>()

  const ensurePartGroup = (id: ReventonPartId): Group => {
    const existing = partGroups.get(id)
    if (existing) return existing
    const node = byName.get(id)
    if (node instanceof Group) {
      partGroups.set(id, node)
      return node
    }
    const group = new Group()
    group.name = id
    model.add(group)
    byName.set(id, group)
    partGroups.set(id, group)
    restores.push(() => {
      group.removeFromParent()
    })
    return group
  }

  // Create groups for all part IDs referenced in PART_MOTIONS when real GLB meshes exist,
  // or only for hotspot ReventonPart__* anchors on synthetic test fixtures.
  const hasRealCarMeshes = byName.has('fixed__20159')
  if (hasRealCarMeshes) {
    for (const id of Object.keys(PART_MOTIONS) as ReventonPartId[]) ensurePartGroup(id)
  } else {
    for (const hotspot of presentation.hotspots) {
      if (isPartNodeName(hotspot.node)) ensurePartGroup(hotspot.node)
    }
  }

  const lampPairs: { parent: Group; left: Group; right: Group }[] = []
  for (const [name, leftId, rightId] of legacyLampPairs) {
    if (byName.has(name) || !presentation.hotspots.some((h) => h.node === name)) continue
    const left = ensurePartGroup(leftId)
    const right = ensurePartGroup(rightId)
    const parent = new Group()
    parent.name = name
    const leftParent = left.parent ?? model
    const rightParent = right.parent ?? model
    model.add(parent)
    parent.add(left, right)
    lampPairs.push({ parent, left, right })
    restores.push(() => {
      leftParent.add(left)
      rightParent.add(right)
      parent.removeFromParent()
    })
  }

  partitionCar(byName, ensurePartGroup, restores)

  const partBindings: PartBinding[] = []
  for (const [partId, group] of partGroups) {
    const spec = PART_MOTIONS[partId]
    if (!spec) continue
    partBindings.push({
      group,
      spec,
      restPosition: group.position.clone(),
      restQuaternion: group.quaternion.clone(),
      pivot: spec.pivot ? new Vector3(...spec.pivot) : null,
    })
  }

  const childBindings: ChildTranslationBinding[] = []
  const tracks = progressActions(presentation).find((a) => a.id === 'explore-parts')?.motion.tracks
  for (const name of WHEEL_GROUP_NAMES) {
    const wheel = byName.get(name)
    if (wheel)
      bindWheel(
        wheel,
        childBindings,
        tracks?.find((t) => t.node === name && t.type === 'translate'),
      )
  }

  // Offsets are relative to the articulated parent, so opening a door
  // rotates the mirror and trim with the hinge at every separation amount.
  function spread(group: Object3D, layers: Record<string, [Vec3, number, number]>) {
    const components = assemblyLayers(group.name)
    for (const child of group.children) {
      const layer = components.find((item) => item.matches.test(child.name))
      const row = layer && layers[layer.id]
      if (!row) continue
      const [delta, start, end] = row
      childBindings.push({
        node: child,
        restPosition: child.position.clone(),
        delta: new Vector3(...delta),
        range: [start, end],
      })
    }
  }
  const extraDoors: { node: Object3D; sign: number; restPosition: Vector3 }[] = []
  for (const sign of [1, -1]) {
    const door = byName.get('Motion__Door_' + sign)
    if (!door?.children.some((c) => c.name.endsWith('__20159'))) continue
    extraDoors.push({ node: door, sign, restPosition: door.position.clone() })
    spread(door, {
      trim: [[-0.32 * sign, 0, 0], 0.31, assemblyWindows.door[1]],
      window: [[0.07 * sign, 0.41, 0], 0.28, 0.48],
      skin: [[0.37 * sign, 0, 0], 0.24, 0.44],
      mirror: [[0.56 * sign, 0.13, -0.06], assemblyWindows.door[0], 0.41],
    })
  }
  for (const side of ['left', 'right'] as const) {
    const seat = partGroups.get(`ReventonPart__seat_${side}`)
    if (seat) {
      // The seam geometry is sewn onto the moving upholstery.
      const upholstery: [Vec3, number, number] = [[0, 0.19, -0.16], ...assemblyWindows.seat]
      spread(seat, { cushion: upholstery, stitch: upholstery })
    }
    const front = partGroups.get(`ReventonPart__headlight_${side}`)
    const rear = partGroups.get(`ReventonPart__taillight_${side}`)
    const sign = side === 'left' ? -1 : 1
    if (front)
      spread(front, {
        lens: [[sign * 0.09, 0.145, -0.14], assemblyWindows.lamp[0], 0.41],
        optics: [[sign * 0.035, 0.058, -0.055], 0.3, assemblyWindows.lamp[1]],
      })
    if (rear)
      spread(rear, {
        lens: [[sign * 0.05, 0.055, 0.38], assemblyWindows.lamp[0], 0.41],
        optics: [[sign * 0.025, 0.028, 0.205], 0.3, assemblyWindows.lamp[1]],
      })
  }
  const hood = partGroups.get('ReventonPart__front_hood')
  if (hood) spread(hood, { panel: [[0, 0.165, -0.01], ...assemblyWindows.hood] })
  const nose = partGroups.get('ReventonPart__front_bumper')
  if (nose) spread(nose, { grille: [[0, 0.46, -0.105], ...assemblyWindows.bumper] })
  const tail = partGroups.get('ReventonPart__rear_bumper')
  if (tail) spread(tail, { grille: [[0, 0.505, 0.045], ...assemblyWindows.bumper] })
  const rearCover = byName.get('Motion__Rear_cover_assembly')
  const rearRest =
    rearCover && byName.has('rear_cover_assembly__19300') ? rearCover.position.clone() : undefined
  if (rearCover && rearRest)
    spread(rearCover, {
      glass: [[0, 0.19, 0], assemblyWindows.cover[0], 0.48],
      truss: [[0, -0.19, 0], 0.31, assemblyWindows.cover[1]],
    })
  // Optional authored tracks can be removed by the editor. Compose every
  // additional displacement from rest, never from the previous frame.
  const resetExtraTranslations = () => {
    if (rearCover && rearRest) rearCover.position.copy(rearRest)
    for (const door of extraDoors) door.node.position.copy(door.restPosition)
  }

  const scratchQuat = new Quaternion()
  const scratchOffset = new Vector3()
  const scratchRotatedPivot = new Vector3()
  const xAxis = new Vector3(1, 0, 0)
  let disposed = false

  return {
    isPartNode(name: string) {
      return isPartNodeName(name) || legacyLampPairs.some(([pair]) => pair === name)
    },
    apply(pose, applyBase) {
      if (disposed) return
      resetExtraTranslations()
      applyBase()
      const p = clampProgress(pose['explore-parts'] ?? 0)

      if (rearCover && rearRest) {
        const extra = smoothstep(REAR_COVER_EXTRA_RANGE[0], REAR_COVER_EXTRA_RANGE[1], p)
        rearCover.position.y += REAR_COVER_EXTRA_Y * extra
        rearCover.position.z += REAR_COVER_EXTRA_Z * extra
      }

      if (extraDoors.length > 0) {
        const doorExtra = smoothstep(DOOR_EXTRA_RANGE[0], DOOR_EXTRA_RANGE[1], p)
        for (let i = 0; i < extraDoors.length; i++) {
          const d = extraDoors[i]!
          d.node.position.x += DOOR_EXTRA_OFFSET_X * d.sign * doorExtra
          d.node.position.y += DOOR_EXTRA_OFFSET_Y * doorExtra
        }
      }

      for (let i = 0; i < childBindings.length; i++) {
        const b = childBindings[i]!
        const t = smoothstep(b.range[0], b.range[1], p)
        b.node.position.copy(b.restPosition).addScaledVector(b.delta, t)
        if (b.carry) {
          const [start, end] = b.carry.range
          b.node.position.addScaledVector(b.carry.delta, clampProgress((p - start) / (end - start)))
        }
      }

      for (let i = 0; i < partBindings.length; i++) {
        const b = partBindings[i]!
        const t = smoothstep(b.spec.range[0], b.spec.range[1], p)
        const liftT =
          b.spec.liftRange && b.spec.liftOffset
            ? smoothstep(b.spec.liftRange[0], b.spec.liftRange[1], p)
            : 0

        scratchOffset.set(b.spec.offset[0] * t, b.spec.offset[1] * t, b.spec.offset[2] * t)
        if (b.spec.liftOffset && liftT > 0) {
          scratchOffset.x += b.spec.liftOffset[0] * liftT
          scratchOffset.y += b.spec.liftOffset[1] * liftT
          scratchOffset.z += b.spec.liftOffset[2] * liftT
        }

        const pitch = b.spec.seat
          ? seatPitch(p, b.spec.seat, scratchOffset)
          : (b.spec.rotateX ?? 0) * t
        if (b.pivot && pitch) {
          scratchQuat.setFromAxisAngle(xAxis, pitch)
          b.group.quaternion.copy(b.restQuaternion).multiply(scratchQuat)
          scratchRotatedPivot.copy(b.pivot).applyQuaternion(scratchQuat)
          b.group.position
            .copy(b.restPosition)
            .add(b.pivot)
            .sub(scratchRotatedPivot)
            .add(scratchOffset)
        } else {
          b.group.quaternion.copy(b.restQuaternion)
          b.group.position.copy(b.restPosition).add(scratchOffset)
        }
      }
      // Both sides translate in model space. Move the paired anchor with their
      // midpoint while keeping the two individual lamp transforms unchanged.
      for (const { parent, left, right } of lampPairs) {
        parent.position.addVectors(left.position, right.position).multiplyScalar(0.5)
        left.position.sub(parent.position)
        right.position.sub(parent.position)
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      resetExtraTranslations()
      for (const b of childBindings) b.node.position.copy(b.restPosition)
      for (const b of partBindings) {
        b.group.position.copy(b.restPosition)
        b.group.quaternion.copy(b.restQuaternion)
      }
      for (let i = restores.length - 1; i >= 0; i--) restores[i]!()
      restores.length = 0
      partBindings.length = 0
      childBindings.length = 0
      partGroups.clear()
    },
  }
}
