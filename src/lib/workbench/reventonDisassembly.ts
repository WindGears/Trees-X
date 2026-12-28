import { Group, Quaternion, Vector3, type Object3D } from 'three'
import { progressActions } from './motionConfig'
import { clampProgress } from './motionPose'
import { lampPairs as legacyLampPairs } from './reventonGeometryMap'
import { seatPath } from './seatRemoval'
import { partitionCar } from './reventonPartition'
import { assemblyLayers, assemblyWindows } from './reventonLayers'
import { bindWheelRemoval, cornerTravel } from './wheelRemoval'
import type { ProductPresentation, Vec3 } from './types'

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
  ReventonPart__front_bumper: { range: [0.01, 0.23], offset: [0, 0, -1.016] },
  ReventonPart__rear_bumper: { range: [0.01, 0.24], offset: [0, 0.025, 1.12] },
  ReventonPart__rear_diffuser: { range: [0, 0.21], offset: [0, 0.02, 1.72] },
  ReventonPart__side_skirt_left: { range: [0.07, 0.32], offset: [-0.94, -0.04, 0] },
  ReventonPart__side_skirt_right: { range: [0.07, 0.32], offset: [0.94, -0.04, 0] },
  ReventonPart__headlight_left: lampMotion(-1, true),
  ReventonPart__headlight_right: lampMotion(1, true),
  ReventonPart__taillight_left: lampMotion(-1, false),
  ReventonPart__taillight_right: lampMotion(1, false),
  ReventonPart__front_bay: { range: [0.22, 0.41], offset: [0, 0.56, 0.0896] },
  ReventonPart__radiator_left: { range: [0.22, 0.41], offset: [-0.17, -0.032, 0.5] },
  ReventonPart__radiator_right: { range: [0.22, 0.41], offset: [0.17, -0.032, 0.5] },
  ReventonPart__intake_left: { range: [0.18, 0.43], offset: [-0.86, 0.82, 0.2] },
  ReventonPart__intake_right: { range: [0.18, 0.43], offset: [0.86, 0.82, 0.2] },
  ReventonPart__fuel_cap: {
    range: [0.18, 0.43],
    offset: [0.86, 0.82, 0.2],
    liftRange: [0.43, 0.55],
    liftOffset: [0.182, 0.168, 0.011],
  },
  ReventonPart__quarter_window_left: { range: [0.22, 0.47], offset: [-0.56, 0.8, -0.16] },
  ReventonPart__quarter_window_right: { range: [0.22, 0.47], offset: [0.56, 0.8, -0.16] },
  ReventonPart__windshield: { range: [0.12, 0.38], offset: [0, 1.01, -0.4] },
  ReventonPart__suspension_front_left: {
    range: cornerTravel.range,
    offset: [-cornerTravel.front, 0, 0],
  },
  ReventonPart__suspension_front_right: {
    range: cornerTravel.range,
    offset: [cornerTravel.front, 0, 0],
  },
  ReventonPart__suspension_rear_left: {
    range: cornerTravel.range,
    offset: [-cornerTravel.rear, 0, 0],
  },
  ReventonPart__suspension_rear_right: {
    range: cornerTravel.range,
    offset: [cornerTravel.rear, 0, 0],
  },
  ReventonPart__engine_shroud_left: { range: [0, 1], offset: [0, 0, 0] },
  ReventonPart__engine_shroud_right: { range: [0, 1], offset: [0, 0, 0] },
  ReventonPart__v12_intake: {
    range: [0.465, 0.58],
    offset: [0, 0.156, 0.275],
    liftRange: [0.565, 0.711],
    liftOffset: [0, 0.84, 0.115],
  },
  ReventonPart__v12_block: { range: [0, 1], offset: [0, 0, 0] },
  ReventonPart__v12_plumbing: { range: [0, 1], offset: [0, 0, 0] },
  // The full-width fascia is wider than the opening between the pillars.
  // It remains mounted. Withdraw the column toward the driver, pass it
  // through the open door, then lift it clear of the seat's exit route.
  ReventonPart__steering_cluster: {
    range: [0.3, 0.4],
    offset: [0, 0.092, 0.29],
    liftRange: [0.4, 0.535],
    liftOffset: [-1.09, 0, 0],
  },
  ReventonPart__cockpit_console: { range: [0, 1], offset: [0, 0, 0] },
  ReventonPart__seat_left: seatTravel(-1),
  ReventonPart__seat_right: seatTravel(1),
}

function lampMotion(sign: number, front: boolean): PartMotionSpec {
  return {
    range: [0.12, 0.225],
    offset: front ? [0.02589 * sign, 0.14096, -0.07114] : [0, 0, 0.294],
    liftRange: [0.217, 0.33],
    liftOffset: front ? [0.40411 * sign, 0.12904, -0.42886] : [0.45 * sign, 0.32, 0],
  }
}
function seatTravel(side: -1 | 1): PartMotionSpec {
  return {
    range: [0.55, 0.89],
    offset: [0, 0, 0],
    pivot: [0, 0.574, -0.466],
    seat: side,
  }
}

const WHEEL_GROUP_NAMES = [
  'Motion__Wheel_1_1',
  'Motion__Wheel_-1_1',
  'Motion__Wheel_1_-1',
  'Motion__Wheel_-1_-1',
] as const

const DOOR_EXTRA_RANGE: readonly [number, number] = [0.02, 0.32]
const DOOR_EXTRA_OFFSET_X = 1.0
const DOOR_EXTRA_OFFSET_Y = 0.37
const REAR_COVER_EXTRA_RANGE: readonly [number, number] = [0.098, 0.35]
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
  // The audited bores are fitted between inventory validation and the first pose.
  // Bind after that one-off step so their surfaces follow the same rigid members.
  const wheels: NonNullable<ReturnType<typeof bindWheelRemoval>>[] = []
  let wheelBindingsReady = false
  function linkWheels() {
    for (const name of WHEEL_GROUP_NAMES) {
      const wheel = byName.get(name)
      const motion =
        wheel &&
        bindWheelRemoval(
          wheel,
          tracks?.find((t) => t.node === name && t.type === 'translate'),
        )
      if (motion) wheels.push(motion)
    }
    wheelBindingsReady = true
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
  const extraDoors: {
    node: Object3D
    sign: number
    restPosition: Vector3
    restQuaternion: Quaternion
  }[] = []
  for (const sign of [1, -1]) {
    const door = byName.get('Motion__Door_' + sign)
    if (!door?.children.some((c) => c.name.endsWith('__20159'))) continue
    extraDoors.push({
      node: door,
      sign,
      restPosition: door.position.clone(),
      restQuaternion: door.quaternion.clone(),
    })
    spread(door, {
      trim: [[-0.43 * sign, -0.07, 0], 0.23, 0.355],
      window: [[-0.175 * sign, 0.14, 0], 0.355, 0.5],
      skin: [[0.31 * sign, 0, 0], 0.315, 0.474],
      mirror: [[0.59 * sign, 0.024, -0.01], assemblyWindows.door[0], 0.315],
    })
  }
  for (const side of ['left', 'right'] as const) {
    const seat = partGroups.get(`ReventonPart__seat_${side}`)
    if (seat) {
      // VPB seams travel with the nearer upholstery surface.
      spread(seat, {
        cushion: [[0, 0.31, -0.365], assemblyWindows.seat[0], 0.984],
        bolster: [[0, 0.21, -0.075], 0.921, assemblyWindows.seat[1]],
      })
    }
    const front = partGroups.get(`ReventonPart__headlight_${side}`)
    const rear = partGroups.get(`ReventonPart__taillight_${side}`)
    const sign = side === 'left' ? -1 : 1
    if (front)
      spread(front, {
        lens: [[sign * 0.05663, 0.30835, -0.15561], assemblyWindows.lamp[0], 0.41],
        optics: [[sign * 0.02427, 0.13215, -0.06669], 0.3, assemblyWindows.lamp[1]],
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
  if (nose) spread(nose, { grille: [[0, 0, -0.301], ...assemblyWindows.bumper] })
  const tail = partGroups.get('ReventonPart__rear_bumper')
  if (tail) spread(tail, { grille: [[0, 0.231, 0.371], ...assemblyWindows.bumper] })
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
    for (const door of extraDoors) {
      door.node.position.copy(door.restPosition)
      door.node.quaternion.copy(door.restQuaternion)
    }
  }

  const moveSeat = seatPath()
  const scratchQuat = new Quaternion()
  const scratchOffset = new Vector3()
  const scratchRotatedPivot = new Vector3()
  const xAxis = new Vector3(1, 0, 0)
  const vertical = new Vector3(0, 1, 0)
  let disposed = false

  return {
    isPartNode(name: string) {
      return isPartNodeName(name) || legacyLampPairs.some(([pair]) => pair === name)
    },
    apply(pose, applyBase) {
      if (disposed) return
      resetExtraTranslations()
      if (!wheelBindingsReady) linkWheels()
      applyBase()
      const p = clampProgress(pose['explore-parts'] ?? 0)

      for (const rig of wheels) rig.apply(p)
      if (rearCover && rearRest) {
        const extra = smoothstep(REAR_COVER_EXTRA_RANGE[0], REAR_COVER_EXTRA_RANGE[1], p)
        rearCover.position.y += REAR_COVER_EXTRA_Y * extra
        rearCover.position.z +=
          REAR_COVER_EXTRA_Z * extra + 0.018 * (smoothstep(0, 0.11, p) - extra)
      }

      if (extraDoors.length > 0) {
        // Only the fitted door needs a clearance movement. Use its actual
        // pitch (also when reversing or scrubbing) and retain the editor's
        // independent lift and structural tracks.
        // Unlatch and lift the free edge while the pin is still in the
        // jamb. Blend in the lateral extraction only after the nose has
        // cleared the wing. Retain the requested opening angle at both ends.
        const transient = smoothstep(0, 0.034, p) * (1 - smoothstep(0.091, 0.208, p))
        const lateral = smoothstep(0.034, 0.089, p)
        const doorExtra = smoothstep(DOOR_EXTRA_RANGE[0], DOOR_EXTRA_RANGE[1], p)
        for (let i = 0; i < extraDoors.length; i++) {
          const d = extraDoors[i]!
          if (transient > 0) {
            const pitch = 2 * Math.asin(clampProgress(-d.node.quaternion.x))
            d.node.quaternion.multiply(
              scratchQuat.setFromAxisAngle(xAxis, -transient * Math.max(0, 0.187 - pitch)),
            )
          }
          const lift = Math.max(0, -d.node.quaternion.x)
          const release = clampProgress(lift / 0.049)
          // Initially lift more than we swing out, clearing the striker and
          // the painted return of the sill before travelling along the slot.
          const clearance = release * (2 - release)
          const guide = clearance ** 3
          const swing = clearance * (0.55 + 0.45 * guide)
          const slide = clearance * (0.18 + 0.82 * guide)
          d.node.quaternion.premultiply(
            scratchQuat.setFromAxisAngle(vertical, d.sign * 0.107 * swing),
          )
          d.node.position.x += DOOR_EXTRA_OFFSET_X * d.sign * doorExtra
          d.node.position.y += DOOR_EXTRA_OFFSET_Y * doorExtra
          if (lateral < 1) d.node.position.lerp(d.restPosition, 1 - lateral)
          d.node.position.z += 0.036 * slide
        }
      }

      for (let i = 0; i < childBindings.length; i++) {
        const b = childBindings[i]!
        const t = smoothstep(b.range[0], b.range[1], p)
        b.node.position.copy(b.restPosition).addScaledVector(b.delta, t)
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

        // Withdraw the return obliquely before the final rise. The cap
        // stays registered with the inlet until its own extraction begins.
        if (
          b.group.name === 'ReventonPart__intake_left' ||
          b.group.name === 'ReventonPart__intake_right' ||
          b.group.name === 'ReventonPart__fuel_cap'
        ) {
          scratchOffset.y -= 0.08 * t * (1 - smoothstep(0.274, 0.41, p))
        }
        if (b.group.name === 'ReventonPart__steering_cluster') {
          const rise = smoothstep(0.51, 0.6, p)
          scratchOffset.y += 0.62 * rise
          scratchOffset.z -= 0.28 * rise
        }
        if (b.pivot && (b.spec.seat || b.spec.rotateX)) {
          if (b.spec.seat) moveSeat(t, b.spec.seat, scratchOffset, scratchQuat)
          else scratchQuat.setFromAxisAngle(xAxis, (b.spec.rotateX ?? 0) * t)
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
      for (const wheel of wheels) wheel.dispose()
      wheels.length = 0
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
