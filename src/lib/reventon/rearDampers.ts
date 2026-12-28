import { Mesh, MeshStandardMaterial, Vector3, type Object3D, type Group } from 'three'
import { shapeMesh } from './shapeMesh'
import { TurnedSurface } from './wheelSurface'

// Two coil-over units on each rear lower wishbone. Centres are fitted to
// the model between the half-shaft, the upper link and the cooling hose.
// The dimensions and pitch are illustrative, not a spring specification.
const paths = [
  [new Vector3(0.565, 0.214, 0.932), new Vector3(0.327, 0.531, 0.994)],
  [new Vector3(0.548, 0.214, 1.145), new Vector3(0.344, 0.531, 1.082)],
] as const

// Crossmember between the upper eyes. Route the web outside the upper
// arm and return the mounting foot to the body rail below its pivot.
function bridge(metal: TurnedSurface) {
  function beam(z0: number, z1: number, outline: number[][]) {
    const face = (z: number) => outline.map(([x, y]) => new Vector3(x!, y!, z))
    const a = face(z0),
      b = face(z1)
    metal.join(a, b, false, true)
    // All outlines are convex in the plane of each end.
    for (let i = 1; i < a.length - 1; i++) {
      metal.fan(a[0]!, [a[i]!, a[i + 1]!], true)
      metal.fan(b[0]!, [b[i]!, b[i + 1]!], false)
    }
  }
  beam(0.962, 1.111, [
    [0.294, 0.546],
    [0.358, 0.546],
    [0.358, 0.552],
    [0.352, 0.556],
    [0.3, 0.556],
    [0.294, 0.552],
  ])
  beam(1.023, 1.052, [
    [0.365, 0.446],
    [0.379, 0.446],
    [0.35, 0.546],
    [0.333, 0.546],
  ])
  beam(1.023, 1.052, [
    [0.301, 0.4384],
    [0.379, 0.4384],
    [0.379, 0.446],
    [0.301, 0.446],
  ])
}

// Drop only the inboard stub of the two half-shafts below the engine
// undertray. The outboard ends remain concentric with the uprights.
function fitShaft(group: Object3D, restore: (() => void)[]) {
  const mesh = group.children.find((m) => m.name.startsWith('fixed__15023__'))
  if (!(mesh instanceof Mesh) || mesh.geometry.index?.count !== 4749 * 3)
    throw new Error('后悬架源网格边界变更')
  // Locate the inboard link pivot outboard of the bank and the spring
  // tower. Keep the outer ball joint and both ties to the upright fixed.
  const arm = group.children.find((m) => m.name.startsWith('fixed__17948__'))
  if (!(arm instanceof Mesh) || arm.geometry.index?.count !== 448 * 3)
    throw new Error('后上摆臂边界变更')
  shapeMesh(arm, restore, (p) => {
    p.x += Math.sign(p.x) * 0.033 * Math.min(1, Math.max(0, (0.648 - Math.abs(p.x)) / 0.32))
  })
  // VPB 25710 / 25719 in the repacked left and right assemblies.
  const vertices = new Set<number>(mesh.geometry.index.array.slice(2099 * 3, 2221 * 3))
  shapeMesh(mesh, restore, (p, index) => {
    if (vertices.has(index)) p.y -= 0.013 * Math.max(0, (0.742 - Math.abs(p.x)) / 0.55)
  })
}

function coilOver(metal: TurnedSurface, spring: TurnedSurface, a: Vector3, b: Vector3) {
  const n = b.clone().sub(a).normalize(),
    length = a.distanceTo(b)
  const u = new Vector3(0, 0, 1).cross(n).normalize()
  const v = n.clone().cross(u)
  function point(t: number) {
    return a.clone().addScaledVector(n, t)
  }
  const loop = (c: Vector3, r: number, p: Vector3, q: Vector3, count = 10) =>
    Array.from({ length: count }, (_, j) => {
      const phase = (Math.PI * 2 * j) / count
      return c
        .clone()
        .addScaledVector(p, r * Math.cos(phase))
        .addScaledVector(q, r * Math.sin(phase))
    })
  function shaft(stations: [number, number][]) {
    let edge = loop(point(stations[0]![0]), stations[0]![1], u, v)
    metal.fan(point(stations[0]![0]), [...edge, edge[0]!], true)
    for (const [t, r] of stations.slice(1)) {
      const next = loop(point(t), r, u, v)
      metal.join(edge, next)
      edge = next
    }
    metal.fan(point(stations.at(-1)![0]), [...edge, edge[0]!], false)
  }
  // Piston, two retaining collars, spring seats and the lower sleeve.
  shaft([
    [0.014, 0.011],
    [0.045, 0.017],
    [0.088, 0.017],
    [0.09, 0.03],
    [0.098, 0.03],
    [0.1, 0.017],
    [length * 0.54, 0.017],
    [length * 0.55, 0.015],
    [length * 0.55, 0.008],
    [length - 0.078, 0.008],
    [length - 0.078, 0.03],
    [length - 0.07, 0.03],
    [length - 0.067, 0.018],
    [length - 0.047, 0.014],
    [length - 0.014, 0.011],
  ])
  for (const endpoint of [a, b]) {
    const eye = (k: number, r: number) => loop(endpoint.clone().addScaledVector(v, k), r, n, u)
    const low = eye(-0.013, 0.019),
      high = eye(0.013, 0.019)
    const inner = eye(-0.013, 0.009),
      outer = eye(0.013, 0.009)
    metal.join(low, high)
    metal.join(inner, outer, true)
    metal.join(inner, low)
    metal.join(high, outer)
    // The bush and pin are concentric with the eye.
    // A pair of tapered cheeks on the two ends of the pin. The upper
    // pair picks up the crossmember, the lower pair the wishbone.
    const sign = endpoint === a ? -1 : 1
    const vertical = new Vector3(0, sign, 0)
    vertical.addScaledVector(v, -vertical.dot(v)).normalize()
    const across = v.clone().cross(vertical)
    for (const k of [-1, 1]) {
      const edge = (distance: number) =>
        Array.from({ length: 8 }, (_, j) => {
          const angle = (j * Math.PI) / 4,
            c = Math.cos(angle),
            s = Math.sin(angle)
          const h = c > 0.01 ? (sign === 1 ? 0.018 : 0.021) : 0.014 * c
          const w = 0.014 * s
          return endpoint
            .clone()
            .addScaledVector(v, distance)
            .addScaledVector(vertical, h)
            .addScaledVector(across, w)
        })
      const back = 0.016 * k - 0.0025,
        front = 0.016 * k + 0.0025
      const a0 = edge(back),
        a1 = edge(front)
      const b0 = loop(endpoint.clone().addScaledVector(v, back), 0.009, vertical, across, 8)
      const b1 = loop(endpoint.clone().addScaledVector(v, front), 0.009, vertical, across, 8)
      metal.join(a0, a1)
      metal.join(b0, b1, true)
      metal.join(b0, a0)
      metal.join(a1, b1)
    }
    const base = eye(-0.02, 0.0088),
      tip = eye(0.02, 0.0088)
    metal.join(base, tip)
    metal.fan(endpoint.clone().addScaledVector(v, -0.02), [...base, base[0]!], true)
    metal.fan(endpoint.clone().addScaledVector(v, 0.02), [...tip, tip[0]!], false)
  }
  const turns = 6,
    steps = turns * 14,
    radius = 0.025,
    wire = 0.004
  const lo = 0.102,
    hi = length - 0.082,
    rise = (hi - lo) / (turns * 2 * Math.PI)
  let previous: Vector3[] | undefined
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * turns * 2 * Math.PI,
      c = Math.cos(angle),
      s = Math.sin(angle)
    const radial = u.clone().multiplyScalar(c).addScaledVector(v, s)
    const tangent = v
      .clone()
      .multiplyScalar(radius * c)
      .addScaledVector(u, -radius * s)
      .addScaledVector(n, rise)
      .normalize()
    const centre = point(lo + angle * rise).addScaledVector(radial, radius)
    const section = loop(centre, wire, radial, tangent.cross(radial), 6)
    if (previous) spring.join(previous, section)
    else spring.fan(centre, [...section, section[0]!], true)
    if (i === steps) spring.fan(centre, [...section, section[0]!], false)
    previous = section
  }
}
export function rearDampers(root: Group, restore: (() => void)[]) {
  for (const side of [-1, 1]) {
    const key = side === 1 ? 'right' : 'left'
    const group = root.getObjectByName('ReventonPart__suspension_rear_' + key)
    if (!group) throw new Error('缺少后悬架')
    const metal = new TurnedSurface(),
      coils = new TurnedSurface()
    fitShaft(group, restore)
    bridge(metal)
    for (const [a, b] of paths) coilOver(metal, coils, a, b)
    for (const [surface, name, color] of [
      [metal, 'dampers', 0x949aa2],
      [coils, 'springs', 0x343940],
    ] as const) {
      const geometry = surface.geometry(side)
      const material = new MeshStandardMaterial({
        name: 'Suspension ' + name,
        color,
        metalness: 0.78,
        roughness: 0.34,
      })
      const mesh = new Mesh(geometry, material)
      mesh.name = 'fitted__' + key + '__' + name
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      restore.push(() => {
        mesh.removeFromParent()
        geometry.dispose()
        material.dispose()
      })
    }
  }
}
