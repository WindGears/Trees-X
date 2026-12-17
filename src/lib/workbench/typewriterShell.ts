import { Matrix3, MathUtils, Mesh, Vector3, type BufferGeometry, type Object3D } from 'three'

export const shellEdition = 'rolled-shoulders-v1'
export const shapedSurfaces = {
  'part-097-surface-0': 40140,
  'part-097-surface-1': 10892,
  'part-097-surface-2': 6240,
  'part-097-surface-3': 3296,
  'part-098-surface-0': 53156,
  'part-098-surface-1': 5488,
  'part-098-surface-2': 3152,
} as const

export type ShellSurface = keyof typeof shapedSurfaces
export const isShellSurface = (name: string): name is ShellSurface =>
  Object.hasOwn(shapedSurfaces, name)

const ramp = MathUtils.smoothstep

// Original model coordinates before the 0.16 gallery transform. Apply the
// same function to adjacent surfaces, including the nickel trim on the hood.
export function formShellPoint(name: ShellSurface, x: number, y: number, z: number, out: Vector3) {
  const r = Math.abs(x)
  shapeVisibleShell(name, x, y, z, out)
  const apron = name.endsWith('-1') || name.endsWith('-2')
  // Closed return walls on the imported model run through the typebar fan
  // and intermediate levers. Roll only these inward edges up under the cover.
  if (name.startsWith('part-097')) {
    if (apron) {
      const inner = (1 - ramp(r, 2.44, 3.22)) * (1 - ramp(z, 0.96, 1.44))
      const front = ramp(z, 1.12, 1.51) * (1 - ramp(r, 3.44, 4.36))
      const rise =
        0.1 +
        0.69 *
          Math.sqrt(Math.max(0, 1 - (x / 4.68) ** 2)) *
          Math.sqrt(Math.max(0.08, 1 - ((z + 0.85) / 3.1) ** 2)) +
        0.07 * ramp(1.9 - z, 0, 3.85)
      // A shallow clearance on the rolled bottom corners leaves both side levers free.
      out.y = turnUp(out.y, rise + 0.224, Math.max(inner, front))
      const toe = ramp(r, 3.48, 4.03) * ramp(z, 0.04, 0.97) * (1 - ramp(out.y, -1.4, -0.91))
      out.x += Math.sign(x) * 0.134 * toe
    }
  } else {
    const rear = (1 - ramp(r, 3.69, 4.23)) * (1 - ramp(z, -2.27, -1.66))
    if (apron) out.y = turnUp(out.y, 0.45, rear)
    // Bring the concealed rear flange forward and above the resting typebars.
    const flange = (1 - ramp(r, 3.7, 4.24)) * (1 - ramp(z, -2.12, -1.49))
    out.z += flange * (0.35 - 0.3 * (z + 2.25))
    out.y += flange * 0.285
  }
  return out
}

function turnUp(y: number, pivot: number, influence: number) {
  const depth = Math.max(0, pivot - y)
  return y + (influence * 0.928 * depth * depth) / (depth + 0.04)
}

function shapeVisibleShell(name: ShellSurface, x: number, y: number, z: number, out: Vector3) {
  const r = Math.abs(x)
  if (name.startsWith('part-097')) {
    // Keep the central nameplate and screw pads fixed. Roll the outside past
    // the fasteners and taper only the two front corners of the upper shell.
    const lift = ramp(y, -0.44, 0.68)
    const shoulder = ramp(r, 1.16, 2.68) * (1 - ramp(r, 2.68, 3.93))
    const wing = ramp(z, -1.68, -0.45)
    const roll = lift * ramp(r, 4.13, 4.555)
    const corner = lift * ramp(r, 1.32, 3.96) * ramp(z, 1.27, 1.955)
    return out.set(
      x + Math.sign(x) * 0.094 * roll * (0.42 + 0.58 * wing),
      y + 0.056 * shoulder * lift * ramp(z, -0.62, 0.69) - 0.018 * roll,
      z - 0.12 * corner,
    )
  }
  // Protect the key aperture and both side mounting planes.
  // Ease the outer sides into a shallow arch ahead of the space bar.
  const lift = ramp(y, -0.49, 0.23)
  // Offset along the radial direction of the existing corner instead of
  // applying two unrelated ramps that meet in a sharp highlight.
  const u = Math.max(0, r - 3.475),
    v = Math.max(0, z - 1.51)
  const radius = Math.sqrt(u * u + v * v)
  if (radius <= 0.713) return out.set(x, y, z)
  const edge = lift * ramp(radius, 0.713, 1.11) * ramp(z, -1.33, 1.33)
  const bow = 1 - (x / 4.605) ** 2
  return out.set(
    x + (0.098 * Math.sign(x) * edge * u) / radius,
    y,
    z + ((0.056 + 0.096 * bow) * edge * v) / radius,
  )
}

// The profile is not an affine transform. Use its local differential to
// transport normals and tangents while keeping the authored UV seams and
// hard edges. No adjacency averaging and no work on animation frames.
export function formShellGeometry(name: ShellSurface, source: BufferGeometry) {
  if (source.index?.count !== shapedSurfaces[name] * 3 || !source.hasAttribute('normal'))
    throw new Error('打字机外壳表面与审核模型不一致。')
  const geometry = source.clone()
  const position = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal')
  const tangent = geometry.getAttribute('tangent')
  const out = new Vector3(),
    temp = new Vector3(),
    n = new Vector3(),
    t = new Vector3()
  const dx = new Vector3(),
    dy = new Vector3(),
    dz = new Vector3()
  const jacobian = new Matrix3(),
    inverseTranspose = new Matrix3()
  const epsilon = 0.00025
  let changed = 0,
    maxOffset = 0,
    minimumVolume = 1
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    formShellPoint(name, x, y, z, out)
    if (out.x === x && out.y === y && out.z === z) continue
    changed++
    maxOffset = Math.max(maxOffset, temp.set(x, y, z).distanceTo(out))
    formShellPoint(name, x + epsilon, y, z, dx).sub(formShellPoint(name, x - epsilon, y, z, temp))
    formShellPoint(name, x, y + epsilon, z, dy).sub(formShellPoint(name, x, y - epsilon, z, temp))
    formShellPoint(name, x, y, z + epsilon, dz).sub(formShellPoint(name, x, y, z - epsilon, temp))
    jacobian.set(dx.x, dy.x, dz.x, dx.y, dy.y, dz.y, dx.z, dy.z, dz.z).multiplyScalar(0.5 / epsilon)
    minimumVolume = Math.min(minimumVolume, jacobian.determinant())
    inverseTranspose.copy(jacobian).invert().transpose()
    n.fromBufferAttribute(normal, i).applyNormalMatrix(inverseTranspose)
    position.setXYZ(i, out.x, out.y, out.z)
    normal.setXYZ(i, n.x, n.y, n.z)
    if (tangent) {
      t.fromBufferAttribute(tangent, i).applyMatrix3(jacobian)
      t.addScaledVector(n, -n.dot(t)).normalize()
      tangent.setXYZ(i, t.x, t.y, t.z)
    }
  }
  if (!changed || !(minimumVolume > 0.04)) {
    geometry.dispose()
    throw new Error('打字机外壳变形超出限制。' + name + ' ' + minimumVolume)
  }
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return { geometry, changed, maxOffset, minimumVolume }
}

export function applyTypewriterShell(root: Object3D) {
  const seen = new Set<ShellSurface>()
  const entries: { mesh: Mesh; original: BufferGeometry; formed: BufferGeometry }[] = []
  const dispose = () => {
    for (const { mesh, original, formed } of entries) {
      mesh.geometry = original
      formed.dispose()
    }
    entries.length = 0
  }
  try {
    root.traverse((node) => {
      if (!(node instanceof Mesh) || !isShellSurface(node.name)) return
      if (seen.has(node.name)) throw new Error('打字机外壳存在重复的表面。')
      seen.add(node.name)
      const original = node.geometry
      const { geometry } = formShellGeometry(node.name, original)
      entries.push({ mesh: node, original, formed: geometry })
      node.geometry = geometry
    })
    if (entries.length !== Object.keys(shapedSurfaces).length)
      throw new Error('打字机的主壳罩或键盘边框缺少表面。')
    return { version: shellEdition, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
