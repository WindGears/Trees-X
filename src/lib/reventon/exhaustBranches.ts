import {
  CatmullRomCurve3,
  CubicBezierCurve3,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Group,
} from 'three'
import { ring, TurnedSurface, type Loop } from './wheelSurface'

// The recovered exhaust meshes include the lower shields and collectors.
// Supply four three-port branches between them and the outside of the two
// banks. This is a packaging study, not a tuned-length exhaust drawing.
function branchSet(front: boolean) {
  const metal = new TurnedSurface()
  const z0 = front ? 0.343 : 0.589
  const inlet = (i: number) => new Vector3(0.273, 0.588, z0 + i * 0.077)
  function flange(x: number) {
    const end: Loop = []
    for (const i of [-1, 1]) {
      for (let j = 0; j <= 6; j++) {
        const angle = Math.PI * (j / 6 + (i === 1 ? 0 : 1))
        end.push(
          new Vector3(x, 0.588 + 0.033 * Math.cos(angle), z0 + 0.081 * i + 0.033 * Math.sin(angle)),
        )
      }
    }
    const holes = [-1, 0, 1].map((k) => ring(inlet(k), x, 0.017, 12))
    for (const i of [-1, 1])
      for (const k of [-1, 1])
        holes.push(ring(new Vector3(0, 0.588 + i * 0.018, z0 + k * 0.0385), x, 0.004, 8))
    return { end, holes }
  }
  const rear = flange(0.253),
    face = flange(0.273)
  metal.end(rear.end, rear.holes, false)
  metal.end(face.end, face.holes, true)
  metal.join(rear.end, face.end, false, true)
  for (let h = 0; h < rear.holes.length; h++) metal.join(rear.holes[h]!, face.holes[h]!, true)
  for (const i of [-1, 0, 1]) {
    const source = inlet(i)
    const end = new Vector3(
      front ? 0.313 : 0.321,
      front ? 0.446 : 0.5,
      (front ? 0.377 : 0.617) + i * 0.039,
    )
    const curve = new CubicBezierCurve3(
      source,
      new Vector3(0.341, 0.588, source.z),
      new Vector3(0.36 - i * 0.008, end.y + 0.058, end.z),
      end,
    )
    const axis = new Vector3(0, 1, 0)
    let last = ring(source, 0.273, 0.02, 12)
    metal.join(face.holes[i + 1]!, last, true)
    for (let step = 1; step <= 8; step++) {
      const t = step / 8,
        centre = curve.getPoint(t),
        tangent = curve.getTangent(t)
      const binormal = tangent.clone().cross(axis).normalize()
      axis.crossVectors(binormal, tangent).normalize()
      const radius = 0.02 - 0.003 * t * t
      const next = Array.from({ length: 12 }, (_, j) => {
        const angle = (Math.PI * j) / 6
        return centre
          .clone()
          .addScaledVector(axis, radius * Math.cos(angle))
          .addScaledVector(binormal, radius * Math.sin(angle))
      })
      metal.join(last, next)
      last = next
    }
  }
  return metal
}

// Route the two collectors over the half-shafts, under the rear arm pivots
// and into the ends of a transverse silencer. Only the exterior envelope is
// shown. The two existing sleeves (24332/24333) define the rear outlet axes.
function rearSection() {
  const metal = new TurnedSurface()
  const centre = new Vector3(0, 0.288, 1.401)
  const profile = (x: number, k: number) =>
    ring(centre, x, 0.045 * k, 20).map((p) => {
      p.z = centre.z + (p.z - centre.z) * 1.17
      return p
    })
  const stations = [
    [0.214, 0.88],
    [0.21, 1],
    [0.199, 1],
    [0.196, 0.97],
    [0.154, 0.97],
    [0.152, 1],
    [0.143, 1],
    [0.141, 0.97],
  ] as const
  for (const side of [-1, 1]) {
    // Short band joining the two existing, slightly offset, tapered
    // collector sections at the forward end.
    const collar = (z: number, r: number) =>
      Array.from({ length: 9 }, (_, i) => {
        const angle = (i * 2 * Math.PI) / 9
        return new Vector3(0.305 * side + r * Math.cos(angle), 0.43 + r * 0.51 * Math.sin(angle), z)
      })
    let edge = collar(0.726, 0.021)
    for (const [z, r] of [
      [0.729, 0.025],
      [0.737, 0.025],
      [0.741, 0.022],
    ] as const) {
      const next = collar(z, r)
      metal.join(edge, next)
      edge = next
    }
    const socket = new Vector3(0, 0.302, 1.396)
    const inlet = ring(socket, 0.214 * side, 0.021, 12)
    let last = profile(0.214 * side, 0.88)
    metal.end(last, [inlet], side > 0)
    for (const [x, k] of stations.slice(1)) {
      const next = profile(x * side, k)
      metal.join(last, next, side > 0)
      last = next
    }
    const feed = new CatmullRomCurve3(
      [
        new Vector3(0.214, 0.302, 1.396),
        new Vector3(0.251, 0.302, 1.396),
        new Vector3(0.298, 0.3, 1.366),
        new Vector3(0.311, 0.296, 1.305),
        new Vector3(0.317, 0.303, 1.23),
        new Vector3(0.338, 0.347, 1.167),
        new Vector3(0.354, 0.383, 1.103),
        new Vector3(0.354, 0.384, 1.014),
        new Vector3(0.354, 0.384, 0.944),
      ].map((p) => p.setX(side * p.x)),
    )
    let rim = inlet
    const across = new Vector3(0, 1, 0)
    for (let j = 1; j <= 16; j++) {
      const t = j / 16,
        at = feed.getPoint(t),
        axis = feed.getTangent(t)
      const up = axis.clone().cross(across).multiplyScalar(side).normalize()
      across.crossVectors(up, axis).multiplyScalar(side).normalize()
      const radius = j === 10 || j === 11 ? 0.024 : 0.021
      const edge = Array.from({ length: 12 }, (_, i) => {
        const angle = (i * Math.PI) / 6
        return at
          .clone()
          .addScaledVector(across, radius * Math.cos(angle))
          .addScaledVector(up, radius * Math.sin(angle))
      })
      metal.join(rim, edge, side < 0)
      rim = edge
    }
    // The original sleeve starts at z = 1.470. Keep a separate shoulder
    // before it meets the stamped two-port plate.
    const neck = (z: number, r: number) =>
      Array.from({ length: 14 }, (_, i) => {
        const theta = (i * Math.PI) / 7
        return new Vector3(0.033 * side + r * Math.cos(theta), 0.258 + r * Math.sin(theta), z)
      })
    let base = neck(1.407, 0.025)
    for (const [z, r] of [
      [1.454, 0.025],
      [1.46, 0.0285],
      [1.471, 0.0285],
    ] as const) {
      const next = neck(z, r)
      metal.join(base, next)
      base = next
    }
  }
  metal.join(profile(-0.141, 0.97), profile(0.141, 0.97))
  return metal
}

export function fitExhaust(root: Group, restore: (() => void)[]) {
  const group = root.getObjectByName('ReventonPart__v12_plumbing')
  if (!group) throw new Error('缺少后舱排气组件')
  const material = new MeshStandardMaterial({
    name: 'Exhaust branches',
    color: 0x938b81,
    metalness: 0.81,
    roughness: 0.51,
  })
  restore.push(() => material.dispose())
  const mid = rearSection().geometry(1)
  const silencer = new Mesh(mid, material)
  silencer.name = 'fitted__rear__silencer'
  silencer.castShadow = silencer.receiveShadow = true
  group.add(silencer)
  restore.push(() => {
    silencer.removeFromParent()
    mid.dispose()
  })
  for (const side of [-1, 1])
    for (const front of [true, false]) {
      const geometry = branchSet(front).geometry(side)
      const mesh = new Mesh(geometry, material)
      mesh.name =
        'fitted__' + (side > 0 ? 'right' : 'left') + (front ? '__frontBranches' : '__rearBranches')
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      restore.push(() => {
        mesh.removeFromParent()
        geometry.dispose()
      })
    }
}
