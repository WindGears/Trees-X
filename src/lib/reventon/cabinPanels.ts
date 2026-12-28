import { Mesh, MeshStandardMaterial, Vector3, type Group, type Object3D } from 'three'
import { shapeMesh } from './shapeMesh'
import { ring, TurnedSurface, type Loop } from './wheelSurface'

function closed(edge: Loop) {
  return [...edge, edge[0]!]
}

function hoop(x: number, y: number, z: number, h: number, w: number, r: number) {
  const loop: Loop = []
  for (let i = 0; i < 4; i++) {
    const a = y + (i === 0 || i === 3 ? 1 : -1) * (h - r)
    const b = z + (i < 2 ? 1 : -1) * (w - r)
    for (let k = 0; k <= 3; k++) {
      const angle = ((i + k / 3) * Math.PI) / 2
      loop.push(new Vector3(x, a + r * Math.cos(angle), b + r * Math.sin(angle)))
    }
  }
  return loop
}

// Provide the missing lower metal carrier between the authored latch, glass
// and interior trim. The two radiused access openings and pressed returns
// are fitted proxies; no unverified window mechanism is animated.
function innerPanel() {
  const metal = new TurnedSurface()
  const outline = [
    [0.384, -1.184],
    [0.462, -1.222],
    [0.554, -1.237],
    [0.612, -1.325],
    [0.65, -1.325],
    [0.669, -1.173],
    [0.688, -0.63],
    [0.691, -0.257],
    [0.665, -0.151],
    [0.603, -0.126],
    [0.51, -0.17],
    [0.393, -0.252],
    [0.37, -0.375],
    [0.37, -1.096],
  ]
  const edge = (x: number, k: number) =>
    outline.map(([y, z]) => new Vector3(x, 0.525 + (y! - 0.525) * k, -0.711 + (z! + 0.711) * k))
  const holes = (x: number, k: number) => [
    hoop(x, 0.526, -0.984, 0.101 * k, 0.14 * k, 0.06),
    hoop(x, 0.532, -0.538, 0.105 * k, 0.224 * k, 0.053),
    ...[
      [0.417, -1.118],
      [0.415, -0.323],
      [0.63, -1.17],
      [0.653, -0.745],
      [0.641, -0.248],
      [0.526, -0.759],
    ].map(([y, z]) => ring(new Vector3(0, y, z), x, 0.007 * k, 12)),
  ]
  const a = edge(0.823, 0.986),
    b = edge(0.826, 1),
    c = edge(0.834, 1),
    d = edge(0.837, 0.986)
  const face = holes(0.823, 1),
    lip = holes(0.827, 0.96),
    rear = holes(0.837, 0.96)
  metal.end(a, face, false)
  metal.end(d, rear, true)
  metal.strip(closed(a), closed(b), false)
  metal.strip(closed(b), closed(c), false)
  metal.strip(closed(c), closed(d), false)
  for (let i = 0; i < face.length; i++) {
    metal.strip(closed(face[i]!), closed(lip[i]!), true)
    metal.strip(closed(lip[i]!), closed(rear[i]!), true)
  }
  // Join the latch backing to the folded forward edge of the panel.
  const tab = (x: number) => hoop(x, 0.557, -1.236, 0.014, 0.02, 0.004)
  const base = tab(0.836),
    end = tab(0.852)
  metal.end(base, [], false)
  metal.end(end, [], true)
  metal.strip(closed(base), closed(end), false)
  return metal
}

// Locate the moving knuckle in the aperture, not inside the front wing.
// A through-pin passes through the bored leaf. The opposite plate and
// shaped support stay in the jamb when the door assembly is removed.
function pinGuide() {
  const surface = new TurnedSurface()
  // The path of the pin centre, sampled from the two-stage opening. The
  // plate is fixed to the jamb, so pulling the whole door out frees its pin.
  const outer = [
    [0.674, -1.4838],
    [0.707, -1.4838],
    [0.72, -1.462],
    [0.731, -1.437],
    [0.731, -1.424],
    [0.707, -1.402],
    [0.692, -1.398],
    [0.674, -1.407],
    [0.669, -1.45],
  ]
  const slot = [
    [0.677, -1.46],
    [0.684, -1.465],
    [0.698, -1.461],
    [0.7, -1.438],
    [0.703, -1.433],
    [0.711, -1.436],
    [0.717, -1.443],
    [0.724, -1.439],
    [0.73, -1.432],
    [0.726, -1.419],
    [0.699, -1.403],
    [0.686, -1.402],
    [0.678, -1.416],
  ]
  const face = (x: number, a: number[][]) => a.map(([y, z]) => new Vector3(x, y!, z!))
  const a = face(0.778, outer),
    b = face(0.783, outer),
    c = face(0.778, slot),
    d = face(0.783, slot)
  surface.end(a, [c], false)
  surface.end(b, [d], true)
  surface.strip(closed(a), closed(b), false)
  surface.strip(closed(c), closed(d), true)
  return surface
}

function doorLeaf() {
  const leaf = new TurnedSurface()
  const pin = new Vector3(0, 0.685, -1.454)
  const profile = [
    [0.677, -1.466],
    [0.69, -1.466],
    [0.697, -1.46],
    [0.697, -1.445],
    [0.66, -1.306],
    [0.652, -1.292],
    [0.611, -1.295],
    [0.612, -1.332],
    [0.65, -1.402],
    [0.671, -1.458],
  ]
  const edge = (x: number) => profile.map(([y, z]) => new Vector3(x, y!, z!))
  const holes = (x: number) => [
    ring(pin, x, 0.007, 24),
    ring(new Vector3(0, 0.627, -1.31), x, 0.0045, 12),
    ring(new Vector3(0, 0.644, -1.31), x, 0.0045, 12),
  ]
  const a = edge(0.82),
    b = edge(0.839)
  const ia = holes(0.82),
    ib = holes(0.839)
  leaf.end(a, ia, false)
  leaf.end(b, ib, true)
  leaf.strip(closed(a), closed(b), false)
  for (let j = 0; j < ia.length; j++) leaf.join(ia[j]!, ib[j]!, true)
  const shaft = ring(pin, 0.776, 0.0056, 24),
    end = ring(pin, 0.85, 0.0056, 24)
  leaf.join(shaft, end)
  leaf.end(shaft, [], false)
  leaf.end(end, [], true)
  for (const [y, z] of [
    [0.627, -1.31],
    [0.644, -1.31],
  ] as const) {
    const center = new Vector3(0, y, z)
    const root = ring(center, 0.816, 0.0041, 12),
      shank = ring(center, 0.839, 0.0041, 12)
    const neck = ring(center, 0.839, 0.007, 6),
      tip = ring(center, 0.844, 0.007, 6)
    leaf.end(root, [], false)
    leaf.join(root, shank)
    leaf.end(neck, [shank], false)
    leaf.join(neck, tip, false, true)
    leaf.end(tip, [], true)
  }
  return leaf
}

// A folded floor channel and the mating upper runner follow the seat base.
// These surfaces show the mounting interface, not a motor or a travel range.
function runners(center: number) {
  const rail = new TurnedSurface()
  function bar(x: number, w: number, y: number, h: number, z: number, length: number, cut = false) {
    const side = (at: number) => hoop(at, y, z, h * 0.5, length * 0.5, Math.min(0.003, h * 0.28))
    const edge = side(x - w * 0.5),
      other = side(x + w * 0.5)
    const holes = (at: number) =>
      cut
        ? [-1, 1].map((sign) =>
            ring(new Vector3(0, y, z + sign * (length * 0.5 - 0.019)), at, 0.0042, 12),
          )
        : []
    const a = holes(x - w * 0.5),
      b = holes(x + w * 0.5)
    rail.end(edge, a, false)
    rail.end(other, b, true)
    rail.strip(closed(edge), closed(other), false)
    for (let i = 0; i < a.length; i++) rail.join(a[i]!, b[i]!, true)
  }
  for (const k of [-1, 1]) {
    const x = center + 0.11 * k
    bar(x, 0.035, 0.15865, 0.0227, -0.512, 0.418, true)
    bar(x, 0.018, 0.175, 0.01, -0.504, 0.366)
    bar(x, 0.028, 0.182, 0.004, -0.504, 0.366)
  }
  return rail
}

export function fitCabin(model: Group, restore: (() => void)[]) {
  function attach(group: Object3D, name: string, surface: TurnedSurface, side: number) {
    const geometry = surface.geometry(side)
    const material = new MeshStandardMaterial({
      name: 'Satin fitting ' + name,
      color: 0x50575f,
      metalness: 0.68,
      roughness: 0.46,
    })
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.position.copy(group.position).negate()
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    restore.push(() => {
      mesh.removeFromParent()
      geometry.dispose()
      material.dispose()
    })
  }
  for (const side of [-1, 1]) {
    const suffix = side === 1 ? 'right' : 'left'
    const seat = model.getObjectByName('ReventonPart__seat_' + suffix)
    const door = model.getObjectByName('Motion__Door_' + side)
    if (!seat || !door) throw new Error('缺少车门或座椅总成')
    const oldCenter = side === 1 ? 0.438 : -0.387
    const center = side === 1 ? 0.427 : -0.413
    for (const child of seat.children) {
      if (!(child instanceof Mesh)) continue
      // Same affine fit for inserts, seams, back and seat pan. Recess the
      // inboard bolster from the tunnel and reserve the floor runner height.
      shapeMesh(child, restore, (v) => {
        v.x = center + (v.x + child.position.x - oldCenter) * 0.907 - child.position.x
        v.y = 0.185 + (v.y + child.position.y - 0.13) * 0.903 - child.position.y
        // Keep the stitch at the shoulder on the surface of its insert.
        if (child.name.startsWith('fixed__18821__') && !child.name.endsWith('__bolster')) {
          const y = v.y + child.position.y
          v.y += 0.002 * Math.max(0, 1 - Math.abs(y - 0.913) / 0.036)
        }
        if (child.name.startsWith('fixed__18981__') && child.name.endsWith('__bolster'))
          v.z += 0.0055
      })
    }
    attach(seat, 'fitted__' + suffix + '__seatRails', runners(center), 1)
    attach(model, 'fitted__' + suffix + '__pinGuide', pinGuide(), side)
    // Move the lower socket and the oblique stay inboard onto the door
    // carrier. The upper pivot stays at the original window rail.
    const stay = door.children.find((m) => m.name.includes('__door_mount_'))
    if (!(stay instanceof Mesh) || stay.geometry.index?.count !== 572 * 3)
      throw Error('侧门支撑杆源对象与记录不一致')
    shapeMesh(stay, restore, (v) => {
      const y = v.y + stay.position.y + door.position.y
      v.x -= side * 0.032 * Math.min(1, Math.max(0, (0.676 - y) / 0.095))
    })
    const hinge = door.children.find((m) => m.name.endsWith('__hinge'))
    if (!(hinge instanceof Mesh) || hinge.geometry.index?.count !== 2602 * 3)
      throw new Error('铰链源对象边界变更')
    const source = hinge.geometry,
      paint = hinge.material
    const leaf = doorLeaf().geometry(side)
    leaf.translate(-door.position.x, -door.position.y, -door.position.z)
    const alloy = new MeshStandardMaterial({
      name: 'Hinge leaf',
      color: 0x656c70,
      metalness: 0.81,
      roughness: 0.39,
    })
    const rest = hinge.position.clone()
    hinge.position.set(0, 0, 0)
    hinge.geometry = leaf
    hinge.material = alloy
    restore.push(() => {
      hinge.position.copy(rest)
      hinge.geometry = source
      hinge.material = paint
      leaf.dispose()
      alloy.dispose()
    })
    attach(door, 'fitted__' + suffix + '__innerPanel', innerPanel(), side)
  }
}
