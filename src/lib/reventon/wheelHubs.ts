import { Box3, Mesh, MeshStandardMaterial, Vector3, type Group } from 'three'
import { caliperSupport } from './caliperSupport'
import { buildCaliper } from './caliperSlot'
import { shapeMesh } from './shapeMesh'
import { openPatches, ring, TurnedSurface, type Loop } from './wheelSurface'

// Recover the five hole centres from the actual 212-face head objects. Front
// and rear discs differ in both inset and scale. All dimensions below are
// fitted display geometry in this GLB's coordinates, not service dimensions.
function boltCentres(mesh: Mesh) {
  const index = mesh.geometry.getIndex()!,
    pos = mesh.geometry.getAttribute('position')
  if (index.count !== 5 * 212 * 3) throw new Error('车轮螺栓源边界已改变')
  const v = new Vector3()
  return Array.from({ length: 5 }, (_, n) => {
    const box = new Box3()
    for (let i = n * 636; i < (n + 1) * 636; i++)
      box.expandByPoint(v.fromBufferAttribute(pos, index.getX(i)))
    return box.getCenter(new Vector3())
  })
}

function fastener(
  surface: TurnedSurface,
  center: Vector3,
  seat: number,
  tip: number,
  angle: number,
) {
  const point = ring(center, tip, 0.0046, 10)
  const shaft = ring(center, tip + 0.0013, 0.0058, 10)
  const root = ring(center, seat, 0.0058, 10)
  const shoulder = ring(center, seat, 0.0102, 12)
  const flange = ring(center, seat + 0.002, 0.0102, 12)
  const hex = ring(center, seat + 0.002, 0.0097, 6, angle)
  const top = ring(center, seat + 0.01, 0.0097, 6, angle)
  const bevel = ring(center, seat + 0.011, 0.0085, 6, angle)
  surface.end(point, [], false)
  surface.join(point, shaft)
  surface.join(shaft, root)
  surface.end(shoulder, [root], false)
  surface.join(shoulder, flange)
  surface.end(flange, [hex], true)
  surface.join(hex, top, false, true)
  surface.join(top, bevel, false, true)
  surface.end(bevel, [], true)
}

function sleeve(
  surface: TurnedSurface,
  center: Vector3,
  back: number,
  front: number,
  radius: number,
  n = 12,
) {
  const a = ring(center, back, radius, n),
    b = ring(center, front, radius, n)
  surface.join(a, b, true)
  return { a, b }
}

function hub(
  center: Vector3,
  holes: Loop,
  back: number,
  face: number,
  nose: number,
  radius: number,
  front: boolean,
) {
  const surface = new TurnedSurface()
  const edge0 = ring(center, back, radius, 48),
    edge1 = ring(center, face, radius, 48)
  const bores = holes.map((pt) => sleeve(surface, pt, back, face, 0.00645))
  const neck = ring(center, back, 0.045, 36)
  const pilot = ring(center, face, 0.0304, 36)
  surface.end(edge0, [neck, ...bores.map((b) => b.a)], false)
  surface.end(edge1, [pilot, ...bores.map((b) => b.b)], true)
  surface.join(edge0, edge1)
  const base = front ? 0.6798 : 0.777
  const stem = ring(center, base, front ? 0.026 : 0.038, 36)
  const shoulder = ring(center, back - 0.012, 0.045, 36)
  if (front) {
    const land = ring(center, 0.757, 0.036, 36)
    surface.join(stem, land)
    surface.join(land, shoulder)
  } else surface.join(stem, shoulder)
  surface.join(shoulder, neck)
  const lip = ring(center, nose - 0.0015, 0.0304, 36)
  const end = ring(center, nose, 0.029, 36)
  surface.join(pilot, lip)
  surface.join(lip, end)
  const bore = sleeve(surface, center, base, nose, 0.018, 36)
  surface.end(stem, [bore.a], false)
  surface.end(end, [bore.b], true)
  return surface
}

function rebuildWheel(root: Group, side: number, front: boolean, restore: (() => void)[]) {
  const name = 'wheel_' + side + '_' + (front ? 1 : -1) + '__'
  function find(id: string, faces: number) {
    const mesh = root.getObjectByName(name + id)
    if (!(mesh instanceof Mesh) || mesh.geometry.index?.count !== faces * 3)
      throw new Error('车轮几何绑定失败 ' + name + id)
    return mesh
  }
  const wheel = find('15731', 19641),
    backing = find('15023__backing', 279)
  const bell = find('18029__bell', 8022),
    disc = find(front ? '15889' : '16102', 5384)
  const bolts = find('15023__bolts', 1060),
    carrier = find('15023__carrier', 130)
  const tyre = find(side === 1 ? '15491' : '15411', 49392)
  if (!tyre.geometry.boundingBox) tyre.geometry.computeBoundingBox()
  const center: Vector3 = tyre.geometry.boundingBox.getCenter(new Vector3())
  // Re-seat the outboard rubber bead on the lip. Keep all tread vertices
  // and the full silhouette. The two axles use different tyre cross sections.
  shapeMesh(tyre, restore, (p) => {
    if (side * p.x < side * center.x) return
    const dy = p.y - center.y,
      dz = p.z - center.z,
      r = Math.hypot(dy, dz)
    const limit = front ? 0.2526 : 0.2675
    if (r > limit || r === 0) return
    const k = (limit - (limit - r) * 0.235) / r
    p.y = center.y + dy * k
    p.z = center.z + dz * k
  })
  for (const trim of [find('15651', 3521), find('15023__finbolts', 4483)]) {
    const rest = trim.position.clone()
    trim.position.add(
      new Vector3(0.003 * side, 0, 0).multiply(trim.scale).applyQuaternion(trim.quaternion),
    )
    restore.push(() => trim.position.copy(rest))
  }
  const holes = boltCentres(bolts)
  const scale = front ? 1 : 1.0589
  const mount = front ? 0.88772 : 0.9038
  const seat = front ? 0.90139 : 0.9284
  const inner = front ? 0.876 : 0.892
  const back = front ? 0.854 : 0.868
  const brakeRadius = front ? 0.072 : 0.076
  const cuts = openPatches(
    wheel,
    side,
    [
      { center, radius: 0.003, fan: true },
      ...holes.map((pt) => ({ center: pt, radius: 0.0123 * scale })),
    ],
    restore,
  )
  const [rear] = openPatches(backing, side, [{ center, radius: 0.086 * scale }], restore)
  const [face] = openPatches(
    bell,
    side,
    [{ center, radius: 0.082 * scale, minX: front ? 0.887 : 0.902 }],
    restore,
  )
  const [plate] = openPatches(
    disc,
    side,
    [{ center, radius: 0.172 * scale, maxX: front ? 0.8226 : 0.834 }],
    restore,
  )

  const rim = new TurnedSurface(),
    rotor = new TurnedSurface(),
    hardware = new TurnedSurface()
  const land = mount + 0.0001
  const bore = sleeve(rim, center, land, front ? 0.9125 : 0.9398, 0.0316, 36)
  const step = ring(center, land, front ? 0.069 : 0.073, 48)
  rim.end(cuts[0]!, [bore.b], true)
  rim.end(rear!, [step], false)
  const seats = holes.map((pt, i) => {
    const axis = Math.atan2(pt.z - center.z, pt.y - center.y)
    const offset = cuts[i + 1]!.reduce((s, v) => s + v.x, 0) / cuts[i + 1]!.length
    if (Math.abs(offset - seat) > 0.001) throw new Error('车轮孔位与栓头不符')
    const plane = Math.max(...cuts[i + 1]!.map((p) => p.x))
    const socket = sleeve(rim, pt, land, plane, 0.0073)
    rim.end(cuts[i + 1]!, [socket.b], true)
    fastener(hardware, pt, plane + 0.00012, back + 0.002, axis)
    return socket.a
  })
  rim.end(step, [bore.a, ...seats], false)

  // The original flat back blocked every bolt and overlapped a solid cone.
  // Open it into an annular rotor and fit the hub behind its mounting face.
  const opening = sleeve(rotor, center, front ? 0.82247 : 0.83385, inner, brakeRadius, 48)
  rotor.end(plate!, [opening.a], false)
  const pilots = [
    sleeve(rotor, center, inner, mount, 0.0318, 36),
    ...holes.map((pt) => sleeve(rotor, pt, inner, mount, 0.0074)),
  ]
  rotor.end(
    opening.b,
    pilots.map((b) => b.a),
    false,
  )
  rotor.end(
    face!,
    pilots.map((b) => b.b),
    true,
  )
  const flange = hub(
    center,
    holes,
    back,
    inner - 0.0001,
    front ? 0.909 : 0.936,
    brakeRadius - 0.0018,
    front,
  )

  function install(
    surface: TurnedSurface,
    label: string,
    color: number,
    roughness: number,
    replace?: Mesh,
  ) {
    const geometry = surface.geometry(side)
    const material = new MeshStandardMaterial({
      name: 'Machined ' + label,
      color,
      metalness: 0.78,
      roughness,
    })
    if (replace) {
      const g = replace.geometry,
        m = replace.material
      replace.geometry = geometry
      replace.material = material
      restore.push(() => {
        replace.geometry = g
        replace.material = m
        geometry.dispose()
        material.dispose()
      })
    } else {
      const mesh = new Mesh(geometry, material)
      mesh.name = name + label
      mesh.position.copy(wheel.position)
      mesh.quaternion.copy(wheel.quaternion)
      mesh.scale.copy(wheel.scale)
      mesh.receiveShadow = mesh.castShadow = true
      wheel.parent!.add(mesh)
      restore.push(() => {
        mesh.removeFromParent()
        geometry.dispose()
        material.dispose()
      })
    }
  }
  const brake = buildCaliper(
    find('19608', front ? 5074 : 5100),
    front ? undefined : find('15023__auxiliary', 6020),
    center,
    side,
    front,
    restore,
  )
  install(brake, 'lining', 0x44474a, 0.63)
  install(caliperSupport(center, front), 'support', 0x5e656d, 0.46)
  install(rim, 'wheelSeat', 0x565c63, 0.42)
  install(rotor, 'discSeat', 0x76797c, 0.43)
  install(flange, 'carrier', 0x696c70, 0.37, carrier)
  install(hardware, 'bolts', 0x83878b, 0.31, bolts)
}

export function fitRunningGear(root: Group, restores: (() => void)[]) {
  for (const side of [-1, 1])
    for (const front of [true, false]) rebuildWheel(root, side, front, restores)
  // VPB 25695/25696 are the final 345 faces of each front suspension
  // view. Their unsteered cylindrical lip swept into the new bracket.
  for (const side of ['left', 'right']) {
    const upright = root.getObjectByName('fixed__15023__suspension_front_' + side)
    if (!(upright instanceof Mesh)) throw new Error('缺少前悬架支座')
    const indices = upright.geometry.getIndex()!.array
    const seat = new Set<number>(indices.subarray(indices.length - 345 * 3))
    shapeMesh(upright, restores, (p, i) => {
      if (!seat.has(i) || Math.abs(p.x) < 0.737) return
      p.x = Math.sign(p.x) * (0.737 + (Math.abs(p.x) - 0.737) * 0.09)
    })
  }
  const liner = root.getObjectByName('fixed__15331__body__arch')
  if (liner instanceof Mesh)
    shapeMesh(liner, restores, (p) => {
      // Lift the inboard edge of the coarse rear arch liner. The body skin
      // and exterior seam are separate meshes and retain their contour.
      if (Math.abs(p.x) > 0.5 && Math.abs(p.x) < 0.56 && p.z > 0.87 && p.z < 1.16 && p.y > 0)
        p.y += 0.023
    })
}
