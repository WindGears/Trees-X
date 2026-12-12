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
import { registerRigidTraceSlice } from './rendering/realtime/ddgi/traceGeometryViews'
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

interface TriangleSliceRule {
  readonly start: number
  readonly count: number
  readonly target: ReventonPartId
}

interface MeshSplitSpec {
  readonly expectedTris: number
  readonly slices: readonly TriangleSliceRule[]
}

interface SpatialSideSlice {
  readonly start: number
  readonly count: number
  readonly negativeX: ReventonPartId
  readonly positiveX: ReventonPartId
}

interface SpatialSideSplitSpec {
  readonly expectedTris: number
  readonly slices: readonly SpatialSideSlice[]
}

/** Verified sequential VPB triangle slices from public/models/reventon(-runtime-v2)/reventon.glb. */
const MESH_SPLIT_SPECS: Readonly<Record<string, MeshSplitSpec>> = {
  // Body paint (VPB 20159, 44,811 tris). VPB 24922 (28,827 tris) is the welded monocoque
  // shell including roof and fenders, so it stays anchored without ragged cuts.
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
  // Engine bay twin carbon side shrouds vs center V12 carbon plenum (VPB 22636, 11,355 tris).
  // Engine bay floor tray [6503..6723) and rear cross-panel [11037..11355) stay on chassis.
  fixed__22636: {
    expectedTris: 11355,
    slices: [
      { start: 0, count: 3246, target: 'ReventonPart__engine_shroud_right' },
      { start: 3246, count: 3257, target: 'ReventonPart__engine_shroud_left' },
      { start: 6723, count: 4314, target: 'ReventonPart__v12_intake' },
    ],
  },
  // Grilles, grille frames, headlight projector rings & shoulder intake meshes (VPB 15731, 325,635 tris).
  // Twin rear cooling radiators [297661..299709) remain mounted on rear chassis.
  fixed__15731: {
    expectedTris: 325635,
    slices: [
      { start: 4129, count: 108688, target: 'ReventonPart__rear_bumper' },
      { start: 112817, count: 108688, target: 'ReventonPart__rear_bumper' },
      { start: 221505, count: 37748, target: 'ReventonPart__front_bumper' },
      { start: 259253, count: 37748, target: 'ReventonPart__front_bumper' },
      { start: 297001, count: 190, target: 'ReventonPart__front_bumper' },
      { start: 297191, count: 190, target: 'ReventonPart__front_bumper' },
      { start: 300357, count: 610, target: 'ReventonPart__rear_bumper' },
      { start: 300967, count: 610, target: 'ReventonPart__rear_bumper' },
      { start: 301577, count: 9560, target: 'ReventonPart__headlight_left' },
      { start: 311137, count: 9560, target: 'ReventonPart__headlight_right' },
      { start: 323621, count: 1148, target: 'ReventonPart__intake_right' },
      { start: 324769, count: 866, target: 'ReventonPart__intake_left' },
    ],
  },
  // Front hood inner liner, steering column, and shoulder intake louvers (VPB 15023, 231,407 tris)
  fixed__15023: {
    expectedTris: 231407,
    slices: [
      { start: 10310, count: 3912, target: 'ReventonPart__front_hood' },
      { start: 42934, count: 4845, target: 'ReventonPart__steering_cluster' },
      { start: 155475, count: 6615, target: 'ReventonPart__intake_left' },
      { start: 170368, count: 6615, target: 'ReventonPart__intake_right' },
    ],
  },
  // Suede steering wheel rim and center tunnel trim (VPB 18501, 12,346 tris)
  fixed__18501: {
    expectedTris: 12346,
    slices: [
      { start: 90, count: 8254, target: 'ReventonPart__steering_cluster' },
      { start: 10500, count: 1846, target: 'ReventonPart__cockpit_console' },
    ],
  },
  // Chrome/metal emblems, gauge rings, rear grille bolts & intake trim (VPB 16262, 26,085 tris)
  fixed__16262: {
    expectedTris: 26085,
    slices: [
      { start: 480, count: 9108, target: 'ReventonPart__cockpit_console' },
      { start: 15064, count: 3136, target: 'ReventonPart__rear_bumper' },
      { start: 18200, count: 1614, target: 'ReventonPart__rear_bumper' },
      { start: 20004, count: 2721, target: 'ReventonPart__rear_bumper' },
      { start: 23757, count: 390, target: 'ReventonPart__v12_intake' },
      { start: 24147, count: 426, target: 'ReventonPart__v12_intake' },
    ],
  },
  // V12 throttle bodies, fuel rails, pulleys & rear transaxle housing (VPB 18029, 57,501 tris)
  fixed__18029: {
    expectedTris: 57501,
    slices: [
      { start: 14578, count: 1652, target: 'ReventonPart__v12_intake' },
      { start: 19486, count: 3728, target: 'ReventonPart__v12_block' },
      { start: 32724, count: 9816, target: 'ReventonPart__v12_intake' },
      { start: 42540, count: 11131, target: 'ReventonPart__v12_block' },
    ],
  },
  // Window rubber gaskets (VPB 15331, 2,287 tris)
  fixed__15331: {
    expectedTris: 2287,
    slices: [
      { start: 1650, count: 77, target: 'ReventonPart__quarter_window_left' },
      { start: 1727, count: 77, target: 'ReventonPart__quarter_window_right' },
      { start: 1804, count: 354, target: 'ReventonPart__windshield' },
    ],
  },
  // Windshield glass (VPB 15103, 4,076 tris); bulkhead glass [0..4) stays anchored to cabin bulkhead
  fixed__15103: {
    expectedTris: 4076,
    slices: [{ start: 4, count: 4072, target: 'ReventonPart__windshield' }],
  },
  // Side quarter glass & taillight outer clear lenses (VPB 21865, 718 tris)
  fixed__21865: {
    expectedTris: 718,
    slices: [
      { start: 0, count: 152, target: 'ReventonPart__quarter_window_left' },
      { start: 152, count: 152, target: 'ReventonPart__quarter_window_right' },
      { start: 304, count: 207, target: 'ReventonPart__taillight_left' },
      { start: 511, count: 207, target: 'ReventonPart__taillight_right' },
    ],
  },
  // Rear bumper badges & center strip (VPB 19528, 166 tris); [82..114) stays on rear deck
  fixed__19528: {
    expectedTris: 166,
    slices: [
      { start: 0, count: 82, target: 'ReventonPart__rear_bumper' },
      { start: 114, count: 52, target: 'ReventonPart__rear_bumper' },
    ],
  },
  // Matte carbon aero/trim (VPB 15651, 12,236 tris)
  fixed__15651: {
    expectedTris: 12236,
    slices: [
      { start: 4944, count: 187, target: 'ReventonPart__rear_diffuser' },
      { start: 5131, count: 187, target: 'ReventonPart__rear_diffuser' },
      { start: 5318, count: 2304, target: 'ReventonPart__rear_diffuser' },
      { start: 7622, count: 284, target: 'ReventonPart__front_bumper' },
      { start: 7906, count: 679, target: 'ReventonPart__side_skirt_left' },
      { start: 8585, count: 123, target: 'ReventonPart__intake_right' },
      { start: 8708, count: 119, target: 'ReventonPart__intake_left' },
      { start: 8827, count: 1646, target: 'ReventonPart__headlight_right' },
      { start: 10473, count: 1646, target: 'ReventonPart__headlight_left' },
      { start: 12119, count: 59, target: 'ReventonPart__intake_left' },
      { start: 12178, count: 58, target: 'ReventonPart__intake_right' },
    ],
  },
  // Seat leather + steering wheel leather (VPB 18661, 24,957 tris)
  fixed__18661: {
    expectedTris: 24957,
    slices: [
      { start: 0, count: 8569, target: 'ReventonPart__steering_cluster' },
      { start: 8569, count: 8142, target: 'ReventonPart__seat_left' },
      { start: 16711, count: 8142, target: 'ReventonPart__seat_right' },
      { start: 24853, count: 104, target: 'ReventonPart__steering_cluster' },
    ],
  },
  // Seat suede cushions (VPB 19691, 10,704 tris)
  fixed__19691: {
    expectedTris: 10704,
    slices: [
      { start: 0, count: 5352, target: 'ReventonPart__seat_right' },
      { start: 5352, count: 5352, target: 'ReventonPart__seat_left' },
    ],
  },
  // Matte carbon interior/exterior accents (VPB 16416, 25,390 tris)
  fixed__16416: {
    expectedTris: 25390,
    slices: [
      { start: 31, count: 162, target: 'ReventonPart__cockpit_console' },
      { start: 193, count: 1952, target: 'ReventonPart__cockpit_console' },
      { start: 2145, count: 4487, target: 'ReventonPart__steering_cluster' },
      { start: 6632, count: 174, target: 'ReventonPart__cockpit_console' },
      { start: 6806, count: 1658, target: 'ReventonPart__cockpit_console' },
      { start: 9756, count: 2456, target: 'ReventonPart__cockpit_console' },
      { start: 12212, count: 2139, target: 'ReventonPart__steering_cluster' },
      { start: 14747, count: 214, target: 'ReventonPart__side_skirt_right' },
      { start: 14961, count: 214, target: 'ReventonPart__side_skirt_left' },
      { start: 15175, count: 1922, target: 'ReventonPart__taillight_left' },
      { start: 17097, count: 1922, target: 'ReventonPart__taillight_right' },
      { start: 19050, count: 1682, target: 'ReventonPart__seat_left' },
      { start: 20732, count: 1682, target: 'ReventonPart__seat_right' },
      { start: 22414, count: 2976, target: 'ReventonPart__steering_cluster' },
    ],
  },
  // Dashboard carbon vs paddle shifters (VPB 19851, 7,764 tris; [6708..7764) roof mirror base stays)
  fixed__19851: {
    expectedTris: 7764,
    slices: [
      { start: 0, count: 3298, target: 'ReventonPart__cockpit_console' },
      { start: 3298, count: 3410, target: 'ReventonPart__steering_cluster' },
    ],
  },
  // Interior gauges/vents vs horn buttons (VPB 18424, 7,022 tris; [6976..7022) roof mirror stays)
  fixed__18424: {
    expectedTris: 7022,
    slices: [
      { start: 0, count: 5996, target: 'ReventonPart__cockpit_console' },
      { start: 5996, count: 980, target: 'ReventonPart__steering_cluster' },
    ],
  },
  // Steering center bull logo vs passenger dash badge (VPB 19061, 112 tris)
  fixed__19061: {
    expectedTris: 112,
    slices: [
      { start: 0, count: 104, target: 'ReventonPart__steering_cluster' },
      { start: 104, count: 8, target: 'ReventonPart__cockpit_console' },
    ],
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

/** Meshes or slice ranges split cleanly left/right by transformed triangle centroid X < 0 vs >= 0. */
const SPATIAL_SIDE_SPLITS: Readonly<Record<string, SpatialSideSplitSpec>> = {
  fixed__16496: {
    expectedTris: 14560,
    slices: [
      {
        start: 0,
        count: 13824,
        negativeX: 'ReventonPart__taillight_left',
        positiveX: 'ReventonPart__taillight_right',
      },
      {
        start: 13824,
        count: 736,
        negativeX: 'ReventonPart__headlight_left',
        positiveX: 'ReventonPart__headlight_right',
      },
    ],
  },
  fixed__16801: {
    expectedTris: 8352,
    slices: [
      {
        start: 0,
        count: 76,
        negativeX: 'ReventonPart__taillight_left',
        positiveX: 'ReventonPart__taillight_right',
      },
      {
        start: 76,
        count: 6674,
        negativeX: 'ReventonPart__headlight_left',
        positiveX: 'ReventonPart__headlight_right',
      },
      {
        start: 6750,
        count: 706,
        negativeX: 'ReventonPart__taillight_left',
        positiveX: 'ReventonPart__taillight_right',
      },
      // [7456..7504) 3rd brake light stays anchored on roof
      {
        start: 7504,
        count: 848,
        negativeX: 'ReventonPart__headlight_left',
        positiveX: 'ReventonPart__headlight_right',
      },
    ],
  },
  fixed__16957: {
    expectedTris: 336,
    slices: [
      // [0..184) 3rd brake light stays anchored on roof
      {
        start: 184,
        count: 152,
        negativeX: 'ReventonPart__taillight_left',
        positiveX: 'ReventonPart__taillight_right',
      },
    ],
  },
  fixed__17643: {
    expectedTris: 1732,
    slices: [
      {
        start: 0,
        count: 1732,
        negativeX: 'ReventonPart__headlight_left',
        positiveX: 'ReventonPart__headlight_right',
      },
    ],
  },
  fixed__19931: {
    expectedTris: 364,
    slices: [
      {
        start: 0,
        count: 364,
        negativeX: 'ReventonPart__headlight_left',
        positiveX: 'ReventonPart__headlight_right',
      },
    ],
  },
  fixed__20434: {
    expectedTris: 214,
    slices: [
      {
        start: 0,
        count: 214,
        negativeX: 'ReventonPart__headlight_left',
        positiveX: 'ReventonPart__headlight_right',
      },
    ],
  },
  fixed__17720: {
    expectedTris: 900,
    slices: [
      {
        start: 0,
        count: 900,
        negativeX: 'ReventonPart__headlight_left',
        positiveX: 'ReventonPart__headlight_right',
      },
    ],
  },
  fixed__17187: {
    expectedTris: 5760,
    slices: [
      {
        start: 0,
        count: 5760,
        negativeX: 'ReventonPart__taillight_left',
        positiveX: 'ReventonPart__taillight_right',
      },
    ],
  },
  fixed__16878: {
    expectedTris: 1024,
    slices: [
      {
        start: 0,
        count: 1024,
        negativeX: 'ReventonPart__taillight_left',
        positiveX: 'ReventonPart__taillight_right',
      },
    ],
  },
  fixed__17415: {
    expectedTris: 330,
    slices: [
      {
        start: 0,
        count: 330,
        negativeX: 'ReventonPart__taillight_left',
        positiveX: 'ReventonPart__taillight_right',
      },
    ],
  },
  fixed__16724: {
    expectedTris: 68,
    slices: [
      {
        start: 0,
        count: 68,
        negativeX: 'ReventonPart__taillight_left',
        positiveX: 'ReventonPart__taillight_right',
      },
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
  ReventonPart__headlight_left: [],
  ReventonPart__headlight_right: [],
  ReventonPart__taillight_left: [],
  ReventonPart__taillight_right: [],
  ReventonPart__intake_left: [],
  ReventonPart__intake_right: [],
  ReventonPart__windshield: [],
  ReventonPart__quarter_window_left: [],
  ReventonPart__quarter_window_right: [],
  ReventonPart__engine_shroud_left: [],
  ReventonPart__engine_shroud_right: [],
  ReventonPart__v12_intake: ['fixed__21785', 'fixed__21144', 'fixed__21705'],
  ReventonPart__v12_block: [
    'fixed__20904',
    'fixed__21464',
    'fixed__21305',
    'fixed__21545',
    'fixed__20824',
    'fixed__21064',
  ],
  ReventonPart__v12_plumbing: ['fixed__21625', 'fixed__21224', 'fixed__20744', 'fixed__17948'],
  ReventonPart__seat_left: [],
  ReventonPart__seat_right: [],
  ReventonPart__steering_cluster: ['fixed__18901'],
  ReventonPart__cockpit_console: ['fixed__19771'],
}

interface PartMotionSpec {
  readonly range: readonly [number, number]
  readonly offset: Vec3
  readonly liftRange?: readonly [number, number]
  readonly liftOffset?: Vec3
  readonly pivot?: Vec3
  readonly rotateX?: number
  readonly rotateY?: number
  readonly rotateYRange?: readonly [number, number]
}

const PART_MOTIONS: Readonly<Record<ReventonPartId, PartMotionSpec>> = {
  // Act 1: Outer shell peel
  ReventonPart__front_hood: {
    range: [0.05, 0.5],
    offset: [0, 0.82, -0.56],
    pivot: [0, 0.74, -1.75],
    rotateX: 0.13,
  },
  ReventonPart__front_bumper: { range: [0.06, 0.52], offset: [0, 0, -1.18] },
  ReventonPart__rear_bumper: { range: [0.06, 0.52], offset: [0, 0.02, 1.12] },
  ReventonPart__rear_diffuser: { range: [0.12, 0.6], offset: [0, 0.01, 1.72] },
  ReventonPart__side_skirt_left: { range: [0.08, 0.54], offset: [-0.54, -0.04, 0] },
  ReventonPart__side_skirt_right: { range: [0.08, 0.54], offset: [0.54, -0.04, 0] },
  // Act 2: Lighting, aero intakes & glazing
  ReventonPart__headlight_left: { range: [0.18, 0.66], offset: [-0.36, 0.18, -0.66] },
  ReventonPart__headlight_right: { range: [0.18, 0.66], offset: [0.36, 0.18, -0.66] },
  ReventonPart__taillight_left: { range: [0.18, 0.66], offset: [-0.36, 0.28, 0.62] },
  ReventonPart__taillight_right: { range: [0.18, 0.66], offset: [0.36, 0.28, 0.62] },
  ReventonPart__intake_left: { range: [0.16, 0.64], offset: [-0.88, 0.66, 0.04] },
  ReventonPart__intake_right: { range: [0.16, 0.64], offset: [0.88, 0.66, 0.04] },
  ReventonPart__quarter_window_left: { range: [0.2, 0.66], offset: [-0.54, 0.34, -0.06] },
  ReventonPart__quarter_window_right: { range: [0.2, 0.66], offset: [0.54, 0.34, -0.06] },
  ReventonPart__windshield: { range: [0.16, 0.64], offset: [0, 0.96, -0.44] },
  // Act 3: Engine bay shrouds & 3-tier V12 powertrain showcase
  ReventonPart__engine_shroud_left: { range: [0.28, 0.74], offset: [-0.68, 0.34, 0.1] },
  ReventonPart__engine_shroud_right: { range: [0.28, 0.74], offset: [0.68, 0.34, 0.1] },
  ReventonPart__v12_intake: { range: [0.4, 0.9], offset: [0, 1.08, 0] },
  ReventonPart__v12_block: { range: [0.46, 0.94], offset: [0, 0.66, 0] },
  ReventonPart__v12_plumbing: { range: [0.52, 0.98], offset: [0, 0.28, 0] },
  // Act 4: L-curve seat extraction (lateral first to clear roof) + forward/low cockpit console
  ReventonPart__seat_left: {
    range: [0.38, 0.76],
    offset: [-0.9, 0, 0],
    liftRange: [0.68, 1.0],
    liftOffset: [0, 0.34, 0.04],
    pivot: [-0.39, 0.57, -0.46],
    rotateY: -0.1,
    rotateYRange: [0.68, 1.0],
  },
  ReventonPart__seat_right: {
    range: [0.38, 0.76],
    offset: [0.9, 0, 0],
    liftRange: [0.68, 1.0],
    liftOffset: [0, 0.34, 0.04],
    pivot: [0.44, 0.57, -0.46],
    rotateY: 0.1,
    rotateYRange: [0.68, 1.0],
  },
  ReventonPart__steering_cluster: { range: [0.46, 0.96], offset: [0, 0.44, -0.56] },
  ReventonPart__cockpit_console: { range: [0.44, 0.94], offset: [0, 0.16, -0.34] },
}

const WHEEL_LAYER_OFFSET_BY_SUFFIX: Readonly<Record<string, number>> = {
  '15411': 1.56, // Left tire
  '15491': 1.56, // Right tire
  '22170': 1.08, // Center cap gold emblem
  '16183': 1.08, // Center cap crest
  '15651': 0.82, // Carbon aero turbine fins
  finbolts: 0.82, // 10 aero-fin bolts split from 15023
  '15731': 0.5, // Forged alloy rim spokes
  '15808': 0.5, // Alloy rim inner barrel
  rim: 0.5, // Inner barrel lip & valve stem split from 15023
  '15889': 0.04, // Front carbon-ceramic rotor
  '16102': 0.04, // Rear carbon-ceramic rotor
  '18029': -0.28, // Caliper body
  '17948': -0.28, // Caliper copper hardware
  '19608': -0.28, // Caliper logo plate
  '15023': -0.28, // Remaining brake carrier / parking caliper
}

const WHEEL_GROUP_NAMES = [
  'Motion__Wheel_1_1',
  'Motion__Wheel_-1_1',
  'Motion__Wheel_1_-1',
  'Motion__Wheel_-1_-1',
] as const

const WHEEL_LAYER_RANGE: readonly [number, number] = [0.24, 0.8]

const DOOR_EXTRA_RANGE: readonly [number, number] = [0.05, 0.48]
const DOOR_EXTRA_OFFSET_X = 1.18
const DOOR_EXTRA_OFFSET_Y = 0.3
const DOOR_LAYER_RANGE: readonly [number, number] = [0.22, 0.74]

const DOOR_LAYER_INWARD = new Set([
  '19771',
  '18581',
  '18424',
  '18110',
  '18821',
  '19851',
  '19141',
  '19061',
  '16262',
  '18981',
])

const REAR_COVER_EXTRA_RANGE: readonly [number, number] = [0.04, 0.46]
const REAR_COVER_EXTRA_Y = 0.96
const REAR_COVER_EXTRA_Z = 0.05
const REAR_COVER_LAYER_RANGE: readonly [number, number] = [0.14, 0.6]
const REAR_COVER_GLASS_Y = 0.24
const REAR_COVER_TRUSS_Y = -0.14

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clampProgress((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function isPartNodeName(name: string): name is ReventonPartId {
  return Object.hasOwn(PART_MOTIONS, name)
}

// Earlier saved presentations annotated each pair with one centre anchor.
const LAMP_PAIRS = [
  ['ReventonPart__headlights', 'ReventonPart__headlight_left', 'ReventonPart__headlight_right'],
  ['ReventonPart__taillights', 'ReventonPart__taillight_left', 'ReventonPart__taillight_right'],
] as const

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
  return registerRigidTraceSlice(derived)
}

function disposeDerivedGeometry(geometry: BufferGeometry) {
  for (const attrName of Object.keys(geometry.attributes)) {
    geometry.deleteAttribute(attrName)
  }
  geometry.dispose()
}

/** Splits wheel_*__15023 welded islands into brake hardware (in place), rim barrel, and fin bolts. */
function classifyWheelHardwareTriangles(
  mesh: Mesh,
  isRear: boolean,
): {
  brake: number[]
  rim: number[]
  finbolts: number[]
} {
  const geo = mesh.geometry
  const pos = geo.getAttribute('position')
  const index = geo.getIndex()
  if (!pos || !index) return { brake: [], rim: [], finbolts: [] }

  const vertCount = pos.count
  const parent = new Int32Array(vertCount)
  for (let i = 0; i < vertCount; i++) parent[i] = i
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]!]!
      x = parent[x]!
    }
    return x
  }
  const unite = (a: number, b: number) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[ra] = rb
  }

  const keyToVert = new Map<string, number>()
  const v = new Vector3()
  for (let i = 0; i < vertCount; i++) {
    v.fromBufferAttribute(pos, i)
    const key = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`
    const prev = keyToVert.get(key)
    if (prev !== undefined) unite(i, prev)
    else keyToVert.set(key, i)
  }

  const totalTris = Math.floor(index.count / 3)
  for (let t = 0; t < totalTris; t++) {
    const a = index.getX(t * 3)
    const b = index.getX(t * 3 + 1)
    const c = index.getX(t * 3 + 2)
    unite(a, b)
    unite(b, c)
  }

  const islands = new Map<number, { tris: number[]; axMin: number; axMax: number }>()
  for (let t = 0; t < totalTris; t++) {
    const root = find(index.getX(t * 3))
    let info = islands.get(root)
    if (!info) {
      info = { tris: [], axMin: Infinity, axMax: -Infinity }
      islands.set(root, info)
    }
    info.tris.push(t)
    for (let k = 0; k < 3; k++) {
      const ax = Math.abs(pos.getX(index.getX(t * 3 + k)))
      if (ax < info.axMin) info.axMin = ax
      if (ax > info.axMax) info.axMax = ax
    }
  }

  const finThreshold = isRear ? 0.99 : 0.93
  const brake: number[] = []
  const rim: number[] = []
  const finbolts: number[] = []
  for (const info of islands.values()) {
    if (info.axMin >= finThreshold) {
      for (const t of info.tris) finbolts.push(t)
    } else if (info.axMax - info.axMin > 0.15 || (info.axMin >= 0.89 && info.axMax >= 0.91)) {
      for (const t of info.tris) rim.push(t)
    } else {
      for (const t of info.tris) brake.push(t)
    }
  }
  return { brake, rim, finbolts }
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
 * borrowed attributes and drives the 4-act disassembly choreography across pose['explore-parts'].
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

  const lampPairs: { parent: Group; left: Group; right: Group }[] = []
  for (const [name, leftId, rightId] of LAMP_PAIRS) {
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

  // 2. Spatial L/R splits for headlights & taillights (applying node matrix for negative-scaled meshes)
  const tmpVert = new Vector3()
  for (const [meshName, spec] of Object.entries(SPATIAL_SIDE_SPLITS)) {
    const obj = byName.get(meshName)
    if (!(obj instanceof Mesh) || !obj.geometry.getIndex()) continue
    const pos = obj.geometry.getAttribute('position')
    const index = obj.geometry.getIndex()!
    const totalTris = Math.floor(index.count / 3)
    if (!pos || totalTris !== spec.expectedTris) continue

    obj.updateMatrix()
    const assigned = new Uint8Array(totalTris)
    const buckets = new Map<ReventonPartId, number[]>()
    const addTri = (part: ReventonPartId, tri: number) => {
      let list = buckets.get(part)
      if (!list) {
        list = []
        buckets.set(part, list)
      }
      list.push(tri)
    }

    for (const slice of spec.slices) {
      const end = slice.start + slice.count
      for (let t = slice.start; t < end; t++) {
        assigned[t] = 1
        let sumX = 0
        for (let k = 0; k < 3; k++) {
          tmpVert.fromBufferAttribute(pos, index.getX(t * 3 + k)).applyMatrix4(obj.matrix)
          sumX += tmpVert.x
        }
        addTri(sumX < 0 ? slice.negativeX : slice.positiveX, t)
      }
    }
    const restTris: number[] = []
    for (let t = 0; t < totalTris; t++) {
      if (assigned[t] === 0) restTris.push(t)
    }
    splitMeshWithBuckets(obj, buckets, restTris)
  }

  // 3. Seat stitching split on fixed__18821 (2,980 tris)
  const stitchMesh = byName.get('fixed__18821')
  if (stitchMesh instanceof Mesh && stitchMesh.geometry.getIndex()) {
    const pos = stitchMesh.geometry.getAttribute('position')
    const index = stitchMesh.geometry.getIndex()!
    const totalTris = Math.floor(index.count / 3)
    if (pos && totalTris === 2980) {
      const seatLeft: number[] = []
      const seatRight: number[] = []
      const restTris: number[] = []
      for (let t = 0; t < totalTris; t++) {
        let cx = 0
        let cy = 0
        let cz = 0
        for (let k = 0; k < 3; k++) {
          const vi = index.getX(t * 3 + k)
          cx += pos.getX(vi)
          cy += pos.getY(vi)
          cz += pos.getZ(vi)
        }
        cx /= 3
        cy /= 3
        cz /= 3
        if (cz >= -0.82 && cz <= -0.1 && cy <= 0.42 && cx <= -0.13 && cx >= -0.66) {
          seatLeft.push(t)
        } else if (cz >= -0.82 && cz <= -0.1 && cy <= 0.42 && cx >= 0.16 && cx <= 0.7) {
          seatRight.push(t)
        } else {
          restTris.push(t)
        }
      }
      splitMeshWithBuckets(
        stitchMesh,
        new Map<ReventonPartId, number[]>([
          ['ReventonPart__seat_left', seatLeft],
          ['ReventonPart__seat_right', seatRight],
        ]),
        restTris,
      )
    }
  }

  // 4. Whole-node reparenting into ReventonPart__* groups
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

  // 5. In-place split of wheel_*__15023 (rim barrel + aero-fin bolts vs brake hardware)
  for (const wheelName of WHEEL_GROUP_NAMES) {
    const wheel = byName.get(wheelName)
    if (!wheel) continue
    const hwMesh = wheel.children.find(
      (c): c is Mesh => c instanceof Mesh && c.name.endsWith('__15023'),
    )
    if (!hwMesh || !hwMesh.geometry.getIndex()) continue
    const { brake, rim, finbolts } = classifyWheelHardwareTriangles(
      hwMesh,
      wheelName.includes('_-1'),
    )
    if (rim.length === 0 && finbolts.length === 0) continue

    const sourceGeo = hwMesh.geometry
    const brakeGeo = buildDerivedGeometry(sourceGeo, brake)
    derivedGeometries.push(brakeGeo)
    hwMesh.geometry = brakeGeo
    restores.push(() => {
      hwMesh.geometry = sourceGeo
    })

    for (const [suffix, tris] of [
      ['rim', rim],
      ['finbolts', finbolts],
    ] as const) {
      if (tris.length === 0) continue
      const subGeo = buildDerivedGeometry(sourceGeo, tris)
      derivedGeometries.push(subGeo)
      const sibling = new Mesh(subGeo, hwMesh.material)
      sibling.name = `${hwMesh.name}__${suffix}`
      sibling.position.copy(hwMesh.position)
      sibling.quaternion.copy(hwMesh.quaternion)
      sibling.scale.copy(hwMesh.scale)
      sibling.castShadow = hwMesh.castShadow
      sibling.receiveShadow = hwMesh.receiveShadow
      sibling.userData = { ...hwMesh.userData, source_object_count: 0 }
      wheel.add(sibling)
      byName.set(sibling.name, sibling)
      restores.push(() => {
        sibling.removeFromParent()
      })
    }
  }

  // 6. Collect deterministic motion bindings (zero allocations inside apply)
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

  // 4-layer scissor door explosion
  const extraDoors: { node: Object3D; sign: number; restPosition: Vector3 }[] = []
  for (const [doorName, sign] of [
    ['Motion__Door_1', 1],
    ['Motion__Door_-1', -1],
  ] as const) {
    const door = byName.get(doorName)
    if (!door || !door.children.some((c) => c.name.endsWith('__20159'))) continue
    extraDoors.push({ node: door, sign, restPosition: door.position.clone() })
    for (const child of door.children) {
      const suffix = child.name.split('__').pop() ?? ''
      let dx: number
      let dy = 0
      if (suffix === '20159') dx = 0.46 * sign
      else if (suffix === '21865') {
        dx = 0.18 * sign
        dy = 0.36
      } else if (suffix === '15731' || suffix === '22093') dx = 0.18 * sign
      else if (DOOR_LAYER_INWARD.has(suffix)) dx = -0.3 * sign
      else continue
      childBindings.push({
        node: child,
        restPosition: child.position.clone(),
        delta: new Vector3(dx, dy, 0),
        range: DOOR_LAYER_RANGE,
      })
    }
  }

  // 3-tier rear cover assembly
  const rearCover = byName.get('Motion__Rear_cover_assembly')
  const rearGlass = byName.get('rear_cover_assembly__19300')
  const rearTruss = byName.get('rear_cover_assembly__15023')
  const rearRest = rearCover && rearGlass ? rearCover.position.clone() : undefined
  // Authored translate tracks are optional. Always compose our extra displacement
  // from rest, even when an editor has removed a track from the saved motion.
  const resetExtraTranslations = () => {
    if (rearCover && rearRest) rearCover.position.copy(rearRest)
    for (const door of extraDoors) door.node.position.copy(door.restPosition)
  }
  if (rearGlass) {
    childBindings.push({
      node: rearGlass,
      restPosition: rearGlass.position.clone(),
      delta: new Vector3(0, REAR_COVER_GLASS_Y, 0),
      range: REAR_COVER_LAYER_RANGE,
    })
  }
  if (rearTruss) {
    childBindings.push({
      node: rearTruss,
      restPosition: rearTruss.position.clone(),
      delta: new Vector3(0, REAR_COVER_TRUSS_Y, 0),
      range: REAR_COVER_LAYER_RANGE,
    })
  }

  const scratchQuat = new Quaternion()
  const scratchOffset = new Vector3()
  const scratchRotatedPivot = new Vector3()
  const xAxis = new Vector3(1, 0, 0)
  const yAxis = new Vector3(0, 1, 0)
  let disposed = false

  return {
    isPartNode(name: string) {
      return isPartNodeName(name) || LAMP_PAIRS.some(([pair]) => pair === name)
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

        const hasRotX = Boolean(b.pivot && b.spec.rotateX)
        const hasRotY = Boolean(b.pivot && b.spec.rotateY)
        if ((hasRotX || hasRotY) && b.pivot) {
          if (hasRotX) {
            scratchQuat.setFromAxisAngle(xAxis, b.spec.rotateX! * t)
          } else {
            const rotT = b.spec.rotateYRange
              ? smoothstep(b.spec.rotateYRange[0], b.spec.rotateYRange[1], p)
              : t
            scratchQuat.setFromAxisAngle(yAxis, b.spec.rotateY! * rotT)
          }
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
      for (const geo of derivedGeometries) disposeDerivedGeometry(geo)
      derivedGeometries.length = 0
      restores.length = 0
      partBindings.length = 0
      childBindings.length = 0
      partGroups.clear()
    },
  }
}
