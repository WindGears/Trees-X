import { MathUtils, Mesh, Vector3 } from 'three'
import type { Kit } from './kit'

// The original photographic reconstruction has a front bridge extending right
// through the type path. Roll the inside lip towards the operator, keeping the
// side fasteners and the outer rear corners. Carry the decal through the same map.
function returnLip(x: number, z: number) {
  const weight = 1 - MathUtils.smoothstep(Math.abs(x), 1.66, 2.54)
  return z + weight * MathUtils.smoothstep(z, -0.163, 0.18) * (0.692 * (1.98 - z))
}
export function openBasket(kit: Kit) {
  const bezel = kit.objects[98]!
  for (const s of bezel.children) {
    if (!(s instanceof Mesh)) continue
    kit.editSurface(s)
    const buffer = kit.geometry(s.name, () => s.geometry.clone())
    s.geometry = buffer
    const pos = buffer.getAttribute('position'),
      normal = buffer.getAttribute('normal'),
      tangent = buffer.getAttribute('tangent')
    const v = new Vector3()
    for (let i = 0; i < pos.count; i++) {
      const worldZ = pos.getZ(i) + bezel.position.z
      if (worldZ > 0.095) continue
      pos.setZ(i, 0.095 + 0.078 * (worldZ - 0.095) - bezel.position.z)
      v.fromBufferAttribute(normal, i)
      v.z /= 0.078
      v.normalize()
      normal.setXYZ(i, v.x, v.y, v.z)
      if (tangent) {
        v.fromBufferAttribute(tangent, i)
        v.z *= 0.078
        v.normalize()
        tangent.setXYZ(i, v.x, v.y, v.z)
      }
    }
    buffer.computeBoundingBox()
    buffer.computeBoundingSphere()
  }
  const n = kit.objects[97]!
  for (const surface of n.children) {
    if (!(surface instanceof Mesh)) continue
    const tag = Number(surface.name.split('-').at(-1))
    if (tag > 3 && tag !== 12) continue
    kit.editSurface(surface)
    const buffer = kit.geometry('hood' + tag, () => surface.geometry.clone())
    surface.geometry = buffer
    const pos = buffer.getAttribute('position'),
      normal = buffer.getAttribute('normal'),
      tangent = buffer.getAttribute('tangent')
    const offset = surface.position.z,
      v = new Vector3()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i) + offset
      if (Math.abs(x) >= 2.54 || z <= -0.163) continue
      const dx = (returnLip(x + 0.0001, z) - returnLip(x - 0.0001, z)) / 0.0002
      const dz = (returnLip(x, z + 0.0001) - returnLip(x, z - 0.0001)) / 0.0002
      pos.setZ(i, returnLip(x, z) - offset)
      // Inverse transpose for (x,y,f(x,z)), including the rolled shoulders.
      v.fromBufferAttribute(normal, i)
      v.z /= dz
      v.x -= dx * v.z
      v.normalize()
      normal.setXYZ(i, v.x, v.y, v.z)
      if (tangent) {
        v.fromBufferAttribute(tangent, i)
        v.z = v.x * dx + v.z * dz
        v.normalize()
        tangent.setXYZ(i, v.x, v.y, v.z)
      }
    }
    buffer.computeBoundingBox()
    buffer.computeBoundingSphere()
  }
}

export function carriage(kit: Kit) {
  const o = kit.objects
  o[95]!.position.y += 0.36
  o[96]!.position.z -= 0.53
  o[96]!.position.y += 0.07
  o[99]!.position.x += 0.25
  o[102]!.position.x -= 0.25
  // Stamped ears carry the spool seats and the two segment braces. Their
  // upper fixtures withdraw after the basket and spools have lifted off.
  for (const side of [-1, 1]) {
    const spool = o[side < 0 ? 99 : 102]!,
      brace = o[side < 0 ? 100 : 101]!
    kit.pin(spool, 'iron', new Vector3(side * 0.205, -0.224, -0.08), 0.068, 0.508)
    kit.pin(brace, 'iron', new Vector3(side * 0.035, -0.224, -0.08), 0.044, 0.508)
    const start = new Vector3(-side * 0.305, 0.12, -0.23)
    kit.pin(spool, 'steel', start.clone().add(new Vector3(0, 0.315, 0)), 0.063, 0.63)
    kit.pin(spool, 'brass', start.clone().add(new Vector3(0, 0.632, 0)), 0.178, 0.061)
    kit.beam(
      brace,
      'iron',
      new Vector3(0, 0.09, -0.05),
      new Vector3(-side * 0.442, 1.222, -0.766),
      0.105,
      0.075,
    )
    kit.beam(
      brace,
      'steel',
      new Vector3(-side * 0.235, 0.09, -0.27),
      new Vector3(-side * 0.442, 1.222, -0.766),
      0.049,
      0.045,
    )
  }
  // Give the scale a narrow ledge between the platen and the plane swept
  // by the slugs. Rollers rest tangentially along the platen.
  o[108]!.position.set(0, 3.443, -2.237)
  o[108]!.scale.z = 0.14
  o[108]!.scale.y = 0.53
  o[107]!.position.z += 0.061
  o[109]!.position.y += 0.45
  o[109]!.position.x -= 0.1
  o[105]!.position.x -= 0.07
  o[106]!.position.x += 0.07
  for (const s of o[107]!.children.slice(7)) {
    if (!(s instanceof Mesh)) continue
    kit.editSurface(s)
    const sign = Math.sign(s.position.x)
    const a = new Vector3(sign * 4.65, 0, 0),
      b = new Vector3(sign * 4.905, -0.24, -0.1)
    const v = b.clone().sub(a)
    s.position.copy(a).lerp(b, 0.5)
    s.scale.y = v.length()
    s.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), v.normalize())
  }
  const bracket = o[103]!
  for (const s of bracket.children) {
    if (!(s instanceof Mesh)) continue
    const tag = Number(s.name.split('-').at(-1))
    kit.editSurface(s)
    if (tag === 0) {
      s.position.y += 0.167
      s.scale.y *= 0.15
      s.scale.z *= 0.75
    }
    if (tag === 1 || tag === 6) {
      s.position.x += Math.sign(s.position.x) * 0.016
      s.position.y += 0.095
      s.scale.y *= 0.822
    }
    if (tag >= 11) {
      s.position.y += 0.02
      s.scale.x *= 0.55
      s.scale.z *= 0.55
    }
    if (tag === 11) s.position.z -= 0.07
  }
}
