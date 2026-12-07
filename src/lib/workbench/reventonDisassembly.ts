import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  Quaternion,
  Sphere,
  Vector3,
  type Object3D,
} from 'three'
import { clampProgress } from './motionPose'
import type { ProductPresentation, Vec3 } from './types'

export type ReventonPartId =
  | 'ReventonPart__front_hood'
  | 'ReventonPart__front_bumper'
  | 'ReventonPart__rear_bumper'
  | 'ReventonPart__rear_diffuser'
  | 'ReventonPart__side_skirt_left'
  | 'ReventonPart__side_skirt_right'
  | 'ReventonPart__intake_left'
  | 'ReventonPart__intake_right'
  | 'ReventonPart__windshield'
  | 'ReventonPart__headlights'
  | 'ReventonPart__taillights'
  | 'ReventonPart__v12_intake'
  | 'ReventonPart__v12_block'
  | 'ReventonPart__v12_plumbing'
  | 'ReventonPart__seat_left'
  | 'ReventonPart__seat_right'
  | 'ReventonPart__cockpit_console'

interface TriangleSliceRule {
  readonly start: number
  readonly count: number
  readonly target: ReventonPartId
}

interface MeshSplitSpec {
  readonly expectedTris: number
  readonly slices: readonly TriangleSliceRule[]
}

/** Verified sequential VPB triangle slices from public/models/reventon(-runtime-v2)/reventon.glb. */
const MESH_SPLIT_SPECS: Readonly<Record<string, MeshSplitSpec>> = {
  // Body paint (VPB 20159, 44,811 tris). VPB 24922 (28,827 tris) is a single welded monocoque
  // island including the roof, so it stays anchored to the monocoque without jagged cuts.
  fixed__20159: {
    expectedTris: 44811,
    slices: [
      { start: 548, count: 2542, target: 'ReventonPart__side_skirt_left' }, // VPB 24872
      { start: 31917, count: 396, target: 'ReventonPart__intake_right' }, // VPB 25029
      { start: 32313, count: 4567, target: 'ReventonPart__front_bumper' }, // VPB 25030
      { start: 36880, count: 3514, target: 'ReventonPart__rear_bumper' }, // VPB 25031
      { start: 40394, count: 1329, target: 'ReventonPart__front_hood' }, // VPB 25066
      { start: 41723, count: 123, target: 'ReventonPart__front_bumper' }, // VPB 25093
      { start: 41846, count: 400, target: 'ReventonPart__intake_left' }, // VPB 25107
      { start: 42246, count: 2565, target: 'ReventonPart__side_skirt_right' }, // VPB 25156
    ],
  },
  // Matte carbon aero/trim (VPB 15651, 12,236 tris)
  fixed__15651: {
    expectedTris: 12236,
    slices: [
      { start: 4944, count: 187, target: 'ReventonPart__rear_diffuser' }, // VPB 24518
      { start: 5131, count: 187, target: 'ReventonPart__rear_diffuser' }, // VPB 24519
      { start: 5318, count: 2304, target: 'ReventonPart__rear_diffuser' }, // VPB 24520
      { start: 7622, count: 284, target: 'ReventonPart__front_bumper' }, // VPB 25037 splitter
      { start: 7906, count: 679, target: 'ReventonPart__side_skirt_left' }, // VPB 25039
      { start: 8585, count: 123, target: 'ReventonPart__intake_right' }, // VPB 25053
      { start: 8708, count: 119, target: 'ReventonPart__intake_left' }, // VPB 25108
      { start: 8827, count: 1646, target: 'ReventonPart__headlights' }, // VPB 25111
      { start: 10473, count: 1646, target: 'ReventonPart__headlights' }, // VPB 25118
      { start: 12119, count: 59, target: 'ReventonPart__intake_left' }, // VPB 25142
      { start: 12178, count: 58, target: 'ReventonPart__intake_right' }, // VPB 25143
    ],
  },
  // Seat leather + steering wheel leather (VPB 18661, 24,957 tris)
  fixed__18661: {
    expectedTris: 24957,
    slices: [
      { start: 0, count: 2530, target: 'ReventonPart__cockpit_console' }, // VPB 23236
      { start: 2530, count: 6039, target: 'ReventonPart__cockpit_console' }, // VPB 23237
      { start: 8569, count: 8142, target: 'ReventonPart__seat_left' }, // VPB 25067
      { start: 16711, count: 8142, target: 'ReventonPart__seat_right' }, // VPB 25068
      { start: 24853, count: 56, target: 'ReventonPart__cockpit_console' }, // VPB 25158
      { start: 24909, count: 48, target: 'ReventonPart__cockpit_console' }, // VPB 25159
    ],
  },
  // Seat suede cushions (VPB 19691, 10,704 tris)
  fixed__19691: {
    expectedTris: 10704,
    slices: [
      { start: 0, count: 5352, target: 'ReventonPart__seat_right' }, // VPB 23072
      { start: 5352, count: 5352, target: 'ReventonPart__seat_left' }, // VPB 23075
    ],
  },
  // Small matte carbon interior/exterior accents (VPB 16416, 25,390 tris)
  fixed__16416: {
    expectedTris: 25390,
    slices: [
      { start: 31, count: 162, target: 'ReventonPart__cockpit_console' }, // VPB 23131
      { start: 193, count: 1952, target: 'ReventonPart__cockpit_console' }, // VPB 23133
      { start: 6632, count: 174, target: 'ReventonPart__cockpit_console' }, // VPB 23136
      { start: 11914, count: 298, target: 'ReventonPart__cockpit_console' }, // VPB 23140
      { start: 14747, count: 214, target: 'ReventonPart__side_skirt_right' }, // VPB 24521
      { start: 14961, count: 214, target: 'ReventonPart__side_skirt_left' }, // VPB 24522
      { start: 15175, count: 1922, target: 'ReventonPart__taillights' }, // VPB 24523
      { start: 17097, count: 1922, target: 'ReventonPart__taillights' }, // VPB 24524
      { start: 19050, count: 1682, target: 'ReventonPart__seat_left' }, // VPB 25072
      { start: 20732, count: 1682, target: 'ReventonPart__seat_right' }, // VPB 25073
      { start: 22414, count: 2976, target: 'ReventonPart__cockpit_console' }, // VPB 25074
    ],
  },
  // Lamp white bulb glass (VPB 16496, 14,560 tris: rear z>=0, front z<0)
  fixed__16496: {
    expectedTris: 14560,
    slices: [
      { start: 0, count: 13824, target: 'ReventonPart__taillights' },
      { start: 13824, count: 736, target: 'ReventonPart__headlights' },
    ],
  },
  // Lamp chrome/metal reflectors (VPB 16801, 8,352 tris; VPB 25062 [7456..7504) stays on roof)
  fixed__16801: {
    expectedTris: 8352,
    slices: [
      { start: 0, count: 76, target: 'ReventonPart__taillights' },
      { start: 76, count: 6674, target: 'ReventonPart__headlights' },
      { start: 6750, count: 706, target: 'ReventonPart__taillights' },
      { start: 7504, count: 848, target: 'ReventonPart__headlights' },
    ],
  },
  // Taillight red glass stripes (VPB 16957, 336 tris; VPB 25042 [0..184) 3rd brake light stays on roof)
  fixed__16957: {
    expectedTris: 336,
    slices: [{ start: 184, count: 152, target: 'ReventonPart__taillights' }],
  },
  // Dashboard carbon (VPB 19851, 7,764 tris; VPB 23282 [6708..7764) roof mirror base stays on roof)
  fixed__19851: {
    expectedTris: 7764,
    slices: [{ start: 0, count: 6708, target: 'ReventonPart__cockpit_console' }],
  },
  // Interior gauges/vents/buttons (VPB 18424, 7,022 tris; VPB 25079 [6976..7022) roof mirror stays on roof)
  fixed__18424: {
    expectedTris: 7022,
    slices: [{ start: 0, count: 6976, target: 'ReventonPart__cockpit_console' }],
  },
  // Rear/underbody dark red reflectors (VPB 18190, 586 tris)
  fixed__18190: {
    expectedTris: 586,
    slices: [
      { start: 0, count: 176, target: 'ReventonPart__v12_plumbing' },
      { start: 176, count: 410, target: 'ReventonPart__rear_bumper' },
    ],
  },
  // Matte rubber engine hoses vs rear bumper ducts (VPB 21384, 8,397 tris)
  fixed__21384: {
    expectedTris: 8397,
    slices: [
      { start: 0, count: 6156, target: 'ReventonPart__v12_plumbing' },
      { start: 6156, count: 1657, target: 'ReventonPart__rear_bumper' },
      { start: 7813, count: 584, target: 'ReventonPart__v12_plumbing' },
    ],
  },
}

/** Whole fixed__* meshes reparented directly under a ReventonPart__* assembly. */
const WHOLE_NODE_ASSIGNMENTS: Readonly<Record<ReventonPartId, readonly string[]>> = {
  ReventonPart__front_hood: ['fixed__22170', 'fixed__22247'],
  ReventonPart__front_bumper: ['fixed__20664'],
  ReventonPart__rear_bumper: [],
  ReventonPart__rear_diffuser: ['fixed__16339'],
  ReventonPart__side_skirt_left: [],
  ReventonPart__side_skirt_right: [],
  ReventonPart__intake_left: [],
  ReventonPart__intake_right: [],
  ReventonPart__windshield: ['fixed__15103'],
  ReventonPart__headlights: ['fixed__17643', 'fixed__19931', 'fixed__20434', 'fixed__17720'],
  ReventonPart__taillights: ['fixed__17187', 'fixed__16878', 'fixed__17415', 'fixed__16724'],
  ReventonPart__v12_intake: ['fixed__22636', 'fixed__21785', 'fixed__21144', 'fixed__21705'],
  ReventonPart__v12_block: [
    'fixed__20904',
    'fixed__21464',
    'fixed__21305',
    'fixed__21545',
    'fixed__20824',
    'fixed__21064',
  ],
  ReventonPart__v12_plumbing: ['fixed__21625', 'fixed__21224', 'fixed__20744'],
  ReventonPart__seat_left: [],
  ReventonPart__seat_right: [],
  ReventonPart__cockpit_console: ['fixed__19771'],
}

interface PartMotionSpec {
  readonly range: readonly [number, number]
  readonly offset: Vec3
  readonly pivot?: Vec3
  readonly rotateX?: number
}

const PART_MOTIONS: Readonly<Record<ReventonPartId, PartMotionSpec>> = {
  ReventonPart__front_hood: {
    range: [0.06, 0.56],
    offset: [0, 0.52, -0.35],
    pivot: [0, 0.48, -2.55],
    rotateX: -0.12,
  },
  ReventonPart__front_bumper: { range: [0.06, 0.54], offset: [0, 0, -0.58] },
  ReventonPart__rear_bumper: { range: [0.08, 0.56], offset: [0, 0, 0.54] },
  ReventonPart__rear_diffuser: { range: [0.14, 0.64], offset: [0, 0.02, 0.76] },
  ReventonPart__side_skirt_left: { range: [0.1, 0.58], offset: [-0.44, 0, 0] },
  ReventonPart__side_skirt_right: { range: [0.1, 0.58], offset: [0.44, 0, 0] },
  ReventonPart__intake_left: { range: [0.16, 0.64], offset: [-0.34, 0.34, 0] },
  ReventonPart__intake_right: { range: [0.16, 0.64], offset: [0.34, 0.34, 0] },
  ReventonPart__windshield: { range: [0.14, 0.62], offset: [0, 0.58, -0.26] },
  ReventonPart__headlights: { range: [0.2, 0.68], offset: [0, 0.16, -0.34] },
  ReventonPart__taillights: { range: [0.2, 0.68], offset: [0, 0.16, 0.36] },
  ReventonPart__v12_intake: { range: [0.34, 0.86], offset: [0, 0.72, 0] },
  ReventonPart__v12_block: { range: [0.42, 0.92], offset: [0, 0.46, 0] },
  ReventonPart__v12_plumbing: { range: [0.48, 0.96], offset: [0, 0.22, 0] },
  ReventonPart__seat_left: { range: [0.44, 0.94], offset: [-0.18, 0.3, 0] },
  ReventonPart__seat_right: { range: [0.44, 0.94], offset: [0.18, 0.3, 0] },
  ReventonPart__cockpit_console: { range: [0.46, 0.96], offset: [0, 0.24, -0.06] },
}

const WHEEL_LAYER_OFFSET_BY_SUFFIX: Readonly<Record<string, number>> = {
  '15411': 0.56, // Left tire
  '15491': 0.56, // Right tire
  '15651': 0.28, // Carbon aero fins
  '22170': 0.28, // Center cap gold emblem
  '16183': 0.28, // Center cap crest
  '15731': 0.0, // Alloy rim outer
  '15808': 0.0, // Alloy rim inner barrel
  '15889': -0.24, // Front brake rotor
  '16102': -0.24, // Rear brake rotor
  '18029': -0.46, // Caliper body
  '17948': -0.46, // Caliper copper hardware
  '19608': -0.46, // Caliper logo plate
  '15023': -0.46, // Hub carrier / upright
}

const WHEEL_GROUP_NAMES = [
  'Motion__Wheel_1_1',
  'Motion__Wheel_-1_1',
  'Motion__Wheel_1_-1',
  'Motion__Wheel_-1_-1',
] as const

const WHEEL_LAYER_RANGE: readonly [number, number] = [0.28, 0.84]
const REAR_COVER_EXTRA_RANGE: readonly [number, number] = [0.05, 0.48]
const REAR_COVER_EXTRA_Y = 0.58
const REAR_COVER_GLASS_RANGE: readonly [number, number] = [0.12, 0.56]
const REAR_COVER_GLASS_Y = 0.16

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clampProgress((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function isPartNodeName(name: string): name is ReventonPartId {
  return name.startsWith('ReventonPart__')
}

function buildDerivedGeometry(
  source: BufferGeometry,
  triIndices: readonly number[],
): BufferGeometry {
  const index = source.getIndex()
  if (!index) throw new Error('Expected indexed source geometry for Reventon disassembly split')
  const triCount = triIndices.length
  let maxVert = 0
  for (let i = 0; i < triCount; i++) {
    const base = triIndices[i]! * 3
    const a = index.getX(base)
    const b = index.getX(base + 1)
    const c = index.getX(base + 2)
    if (a > maxVert) maxVert = a
    if (b > maxVert) maxVert = b
    if (c > maxVert) maxVert = c
  }
  const indexArray = maxVert > 65535 ? new Uint32Array(triCount * 3) : new Uint16Array(triCount * 3)
  for (let i = 0; i < triCount; i++) {
    const srcBase = triIndices[i]! * 3
    const dstBase = i * 3
    indexArray[dstBase] = index.getX(srcBase)
    indexArray[dstBase + 1] = index.getX(srcBase + 1)
    indexArray[dstBase + 2] = index.getX(srcBase + 2)
  }
  const derived = new BufferGeometry()
  for (const [attrName, attr] of Object.entries(source.attributes)) {
    derived.setAttribute(attrName, attr)
  }
  derived.userData = { ...source.userData }
  derived.setIndex(new BufferAttribute(indexArray, 1))
  const pos = source.getAttribute('position')
  if (pos) {
    // Compute tight bounds strictly from the slice's referenced indices, not the shared buffer.
    const box = new Box3()
    const v = new Vector3()
    for (let i = 0; i < indexArray.length; i++) {
      v.fromBufferAttribute(pos, indexArray[i]!)
      box.expandByPoint(v)
    }
    derived.boundingBox = box
    const sphere = new Sphere()
    box.getBoundingSphere(sphere)
    derived.boundingSphere = sphere
  }
  return derived
}

function disposeDerivedGeometry(geometry: BufferGeometry) {
  for (const attrName of Object.keys(geometry.attributes)) {
    geometry.deleteAttribute(attrName)
  }
  geometry.dispose()
}

/** Finds the 3,912-triangle hood liner island inside fixed__15023 local bounds. */
function findHoodLinerTriangles(mesh: Mesh): number[] {
  const geo = mesh.geometry
  const pos = geo.getAttribute('position')
  const index = geo.getIndex()
  if (!pos || !index) return []
  const totalTris = Math.floor(index.count / 3)
  const candidates: number[] = []
  const v = new Vector3()
  for (let t = 0; t < totalTris; t++) {
    let inside = true
    for (let k = 0; k < 3; k++) {
      const vi = index.getX(t * 3 + k)
      v.fromBufferAttribute(pos, vi)
      if (v.x < -0.56 || v.x > 0.56 || v.y < -0.2 || v.y > 0.18 || v.z < -2.62 || v.z > -1.72) {
        inside = false
        break
      }
    }
    if (inside) candidates.push(t)
  }
  if (!candidates.length) return []

  const keyToTris = new Map<string, number[]>()
  const triKeys = new Map<number, string[]>()
  for (const t of candidates) {
    const keys: string[] = []
    for (let k = 0; k < 3; k++) {
      const vi = index.getX(t * 3 + k)
      v.fromBufferAttribute(pos, vi)
      const key = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`
      keys.push(key)
      let bucket = keyToTris.get(key)
      if (!bucket) {
        bucket = []
        keyToTris.set(key, bucket)
      }
      bucket.push(t)
    }
    triKeys.set(t, keys)
  }

  const visited = new Set<number>()
  const box = new Box3()
  for (const seed of candidates) {
    if (visited.has(seed)) continue
    const island: number[] = []
    const stack = [seed]
    visited.add(seed)
    box.makeEmpty()
    while (stack.length > 0) {
      const cur = stack.pop()!
      island.push(cur)
      for (let k = 0; k < 3; k++) {
        const vi = index.getX(cur * 3 + k)
        v.fromBufferAttribute(pos, vi)
        box.expandByPoint(v)
      }
      for (const key of triKeys.get(cur)!) {
        for (const nb of keyToTris.get(key)!) {
          if (!visited.has(nb)) {
            visited.add(nb)
            stack.push(nb)
          }
        }
      }
    }
    if (
      island.length >= 3500 &&
      island.length <= 4500 &&
      box.min.x < -0.5 &&
      box.max.x > 0.5 &&
      box.min.z < -2.55 &&
      box.max.z > -1.78 &&
      box.max.y > 0.115
    ) {
      return island
    }
  }
  return []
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
  apply(pose: Readonly<Record<string, number>>): void
  isPartNode(name: string): boolean
  dispose(): void
}

/**
 * Splits fixed Reventon meshes into semantic sub-assemblies with zero-copy borrowed attributes
 * and drives the multi-layer disassembly choreography across pose['explore-parts'].
 */
export function prepareReventonDisassembly(
  model: Group,
  presentation: ProductPresentation,
): ReventonDisassemblyController {
  const byName = new Map<string, Object3D>()
  model.traverse((node) => {
    if (node.name && !byName.has(node.name)) byName.set(node.name, node)
  })

  const derivedGeometries: BufferGeometry[] = []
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

  const splitMeshWithBuckets = (
    origMesh: Mesh,
    buckets: Map<ReventonPartId, number[]>,
    restTris: number[],
  ) => {
    if (buckets.size === 0) return
    const sourceGeo = origMesh.geometry
    const origParent = origMesh.parent ?? model
    const origPos = origMesh.position.clone()
    const origQuat = origMesh.quaternion.clone()
    const origScale = origMesh.scale.clone()

    let reusedOriginalMesh = false
    if (restTris.length > 0) {
      const restGeo = buildDerivedGeometry(sourceGeo, restTris)
      derivedGeometries.push(restGeo)
      origMesh.geometry = restGeo
      restores.push(() => {
        origMesh.geometry = sourceGeo
      })
    }

    for (const [partId, triList] of buckets) {
      if (triList.length === 0) continue
      const targetGroup = ensurePartGroup(partId)
      const subGeo = buildDerivedGeometry(sourceGeo, triList)
      derivedGeometries.push(subGeo)
      if (!reusedOriginalMesh && restTris.length === 0) {
        reusedOriginalMesh = true
        origMesh.geometry = subGeo
        targetGroup.add(origMesh)
        restores.push(() => {
          origMesh.geometry = sourceGeo
          origParent.add(origMesh)
          origMesh.position.copy(origPos)
          origMesh.quaternion.copy(origQuat)
          origMesh.scale.copy(origScale)
        })
      } else {
        const sibling = new Mesh(subGeo, origMesh.material)
        sibling.name = `${origMesh.name}__${partId.slice('ReventonPart__'.length)}`
        sibling.position.copy(origPos)
        sibling.quaternion.copy(origQuat)
        sibling.scale.copy(origScale)
        sibling.castShadow = origMesh.castShadow
        sibling.receiveShadow = origMesh.receiveShadow
        sibling.userData = { ...origMesh.userData, source_object_count: 0 }
        targetGroup.add(sibling)
        restores.push(() => {
          sibling.removeFromParent()
        })
      }
    }
  }

  // 1. Sequential VPB triangle splits on verified fixed__* meshes
  for (const [meshName, spec] of Object.entries(MESH_SPLIT_SPECS)) {
    const obj = byName.get(meshName)
    if (!(obj instanceof Mesh) || !obj.geometry.getIndex()) continue
    const totalTris = Math.floor(obj.geometry.getIndex()!.count / 3)
    if (totalTris !== spec.expectedTris) continue

    const assigned = new Uint8Array(totalTris)
    const buckets = new Map<ReventonPartId, number[]>()
    for (const slice of spec.slices) {
      let list = buckets.get(slice.target)
      if (!list) {
        list = []
        buckets.set(slice.target, list)
      }
      const end = slice.start + slice.count
      for (let t = slice.start; t < end; t++) {
        assigned[t] = 1
        list.push(t)
      }
    }
    const restTris: number[] = []
    for (let t = 0; t < totalTris; t++) {
      if (assigned[t] === 0) restTris.push(t)
    }
    splitMeshWithBuckets(obj, buckets, restTris)
  }

  // 2. Spatial hood-liner island split on fixed__15023
  const plasticMesh = byName.get('fixed__15023')
  if (plasticMesh instanceof Mesh && plasticMesh.geometry.getIndex()) {
    const hoodTris = findHoodLinerTriangles(plasticMesh)
    if (hoodTris.length > 0) {
      const totalTris = Math.floor(plasticMesh.geometry.getIndex()!.count / 3)
      const hoodSet = new Set(hoodTris)
      const restTris: number[] = []
      for (let t = 0; t < totalTris; t++) {
        if (!hoodSet.has(t)) restTris.push(t)
      }
      splitMeshWithBuckets(
        plasticMesh,
        new Map<ReventonPartId, number[]>([['ReventonPart__front_hood', hoodTris]]),
        restTris,
      )
    }
  }

  // 3. Whole-node reparenting into ReventonPart__* groups
  for (const [partId, nodeNames] of Object.entries(WHOLE_NODE_ASSIGNMENTS) as [
    ReventonPartId,
    readonly string[],
  ][]) {
    for (const nodeName of nodeNames) {
      const node = byName.get(nodeName)
      if (!node) continue
      const origParent = node.parent ?? model
      const origPos = node.position.clone()
      const origQuat = node.quaternion.clone()
      const origScale = node.scale.clone()
      ensurePartGroup(partId).add(node)
      restores.push(() => {
        origParent.add(node)
        node.position.copy(origPos)
        node.quaternion.copy(origQuat)
        node.scale.copy(origScale)
      })
    }
  }

  // 4. Collect deterministic motion bindings (zero allocations inside apply)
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
  for (const wheelName of WHEEL_GROUP_NAMES) {
    const wheel = byName.get(wheelName)
    if (!wheel || wheel.children.length === 0) continue
    const tire = wheel.children.find((c) => /__(15411|15491)$/.test(c.name))
    if (!tire) continue
    tire.updateMatrix()
    const axleDir = new Vector3(1, 0, 0).transformDirection(tire.matrix).normalize()
    const rightSide = wheelName === 'Motion__Wheel_1_1' || wheelName === 'Motion__Wheel_1_-1'
    if (rightSide && axleDir.x < 0) axleDir.negate()
    if (!rightSide && axleDir.x > 0) axleDir.negate()
    for (const child of wheel.children) {
      const suffix = child.name.split('__').pop() ?? ''
      const offset = WHEEL_LAYER_OFFSET_BY_SUFFIX[suffix]
      if (offset === undefined || offset === 0) continue
      childBindings.push({
        node: child,
        restPosition: child.position.clone(),
        delta: axleDir.clone().multiplyScalar(offset),
        range: WHEEL_LAYER_RANGE,
      })
    }
  }

  const rearCover = byName.get('Motion__Rear_cover_assembly')
  const rearGlass = byName.get('rear_cover_assembly__19300')
  const hasRealRearCover = Boolean(rearCover && rearGlass)
  if (rearGlass) {
    childBindings.push({
      node: rearGlass,
      restPosition: rearGlass.position.clone(),
      delta: new Vector3(0, REAR_COVER_GLASS_Y, 0),
      range: REAR_COVER_GLASS_RANGE,
    })
  }

  const scratchQuat = new Quaternion()
  const scratchOffset = new Vector3()
  const scratchRotatedPivot = new Vector3()
  const xAxis = new Vector3(1, 0, 0)
  let disposed = false

  return {
    isPartNode(name: string) {
      return isPartNodeName(name)
    },
    apply(pose: Readonly<Record<string, number>>) {
      if (disposed) return
      const p = clampProgress(pose['explore-parts'] ?? 0)

      if (hasRealRearCover && rearCover) {
        const extra = smoothstep(REAR_COVER_EXTRA_RANGE[0], REAR_COVER_EXTRA_RANGE[1], p)
        rearCover.position.y += REAR_COVER_EXTRA_Y * extra
      }

      for (let i = 0; i < childBindings.length; i++) {
        const b = childBindings[i]!
        const t = smoothstep(b.range[0], b.range[1], p)
        b.node.position.copy(b.restPosition).addScaledVector(b.delta, t)
      }

      for (let i = 0; i < partBindings.length; i++) {
        const b = partBindings[i]!
        const t = smoothstep(b.spec.range[0], b.spec.range[1], p)
        if (b.pivot && b.spec.rotateX) {
          scratchQuat.setFromAxisAngle(xAxis, b.spec.rotateX * t)
          b.group.quaternion.copy(b.restQuaternion).multiply(scratchQuat)
          scratchRotatedPivot.copy(b.pivot).applyQuaternion(scratchQuat)
          scratchOffset.set(b.spec.offset[0], b.spec.offset[1], b.spec.offset[2]).multiplyScalar(t)
          b.group.position
            .copy(b.restPosition)
            .add(b.pivot)
            .sub(scratchRotatedPivot)
            .add(scratchOffset)
        } else {
          b.group.quaternion.copy(b.restQuaternion)
          b.group.position.set(
            b.restPosition.x + b.spec.offset[0] * t,
            b.restPosition.y + b.spec.offset[1] * t,
            b.restPosition.z + b.spec.offset[2] * t,
          )
        }
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const b of childBindings) b.node.position.copy(b.restPosition)
      for (const b of partBindings) {
        b.group.position.copy(b.restPosition)
        b.group.quaternion.copy(b.restQuaternion)
      }
      for (let i = restores.length - 1; i >= 0; i--) restores[i]!()
      for (const geo of derivedGeometries) disposeDerivedGeometry(geo)
      derivedGeometries.length = 0
      restores.length = 0
      partBindings.length = 0
      childBindings.length = 0
      partGroups.clear()
    },
  }
}
