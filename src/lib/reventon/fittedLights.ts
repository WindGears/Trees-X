import { Mesh, MeshStandardMaterial, Vector3, type Group } from 'three'
import { shapeMesh } from './shapeMesh'
import { TurnedSurface } from './wheelSurface'

// Area-weighted outer lens normal and its two in-plane axes. Mirror X for
// the left unit. The cover stays in the original wing aperture.
const normal = new Vector3(0.1618, 0.881, -0.4446).normalize()
const along = new Vector3(0.4606, 0.331, 0.8236).normalize()
const across = normal.clone().cross(along).normalize()
const centre = new Vector3(0.667, 0.547, -2.222)
const outline = [
  [-0.238, -0.02, 0.017],
  [-0.197, -0.057, 0.017],
  [-0.03, -0.037, 0.019],
  [0.041, -0.029, 0.02],
  [0.101, -0.022, 0.018],
  [0.202, -0.01, 0.014],
  [0.246, -0.005, 0.011],
  [0.25, 0.001, 0.011],
  [0.236, 0.032, 0.012],
  [0.068, 0.079, 0.02],
  [0.005, 0.096, 0.021],
  [-0.031, 0.104, 0.019],
  [-0.174, 0.143, 0.015],
  [-0.201, 0.076, 0.017],
  [-0.219, 0.031, 0.017],
] as const

function locate(p: Vector3, x: number, y: number, z: number, side: number) {
  p.copy(centre).addScaledVector(along, x).addScaledVector(across, y).addScaledVector(normal, z)
  p.x *= side
}

// The black backing extended underneath the painted wing. Form the
// replacement from the pre-existing lens outline with a return and a
// recessed tray, leaving an open mouth for the reflector cassette.
function bucket() {
  const sheet = new TurnedSurface()
  const section = (s: number, d: number) =>
    outline.map(
      ([x, y, z]) =>
        new Vector3(z - d * Math.min(1, 1.23 + x * 4.6), x * s, 0.027 + (y - 0.027) * s),
    )
  const back = section(0.905, 0.118),
    shoulder = section(0.959, 0.105)
  const rim = section(0.981, 0.005),
    lip = section(0.955, 0.005),
    inside = section(0.937, 0.102),
    floor = section(0.891, 0.113)
  sheet.end(back, [], false)
  sheet.join(back, shoulder, false, true)
  sheet.join(shoulder, rim, false, true)
  sheet.join(rim, lip)
  sheet.join(lip, inside, false, true)
  sheet.join(inside, floor, false, true)
  sheet.end(floor, [], true)
  return sheet.geometry(1)
}

export function fitHeadlights(root: Group, restore: (() => void)[]) {
  for (const side of [-1, 1]) {
    const lamp = root.getObjectByName('ReventonPart__headlight_' + (side === 1 ? 'right' : 'left'))
    if (!lamp) throw new Error('缺少前灯')
    for (const m of lamp.children) {
      if (!(m instanceof Mesh) || m.name.startsWith('fixed__19931')) continue
      if (m.name.endsWith('__bucket')) {
        const original = m.geometry,
          coating = m.material
        if (original.index?.count !== 168 * 3) throw new Error('前灯后壳边界变更')
        const geometry = bucket()
        // The borrowed backing carried an AO map for the discarded source
        // UV islands. The new tray has its own untextured graphite surface.
        const graphite = new MeshStandardMaterial({
          name: 'Headlamp housing',
          color: 0x303236,
          metalness: 0.16,
          roughness: 0.46,
        })
        restore.push(() => {
          m.geometry = original
          m.material = coating
          geometry.dispose()
          graphite.dispose()
        })
        const pos = geometry.getAttribute('position'),
          v = new Vector3()
        for (let i = 0; i < pos.count; i++) {
          locate(v, pos.getY(i), pos.getZ(i), pos.getX(i), side)
          v.sub(m.position)
          pos.setXYZ(i, v.x, v.y, v.z)
        }
        if (side < 0) {
          const order = geometry.getIndex()!.array
          for (let i = 0; i < order.length; i += 3) {
            const value = order[i]!
            order[i] = order[i + 1]!
            order[i + 1] = value
          }
        }
        geometry.computeVertexNormals()
        geometry.computeBoundingBox()
        geometry.computeBoundingSphere()
        m.geometry = geometry
        m.material = graphite
        continue
      }
      // Locate the original circular projector as a unit, including the
      // socket in its reflector. Retain the indicator cells and LED rows.
      m.updateMatrix()
      const inverse = m.matrix.clone().invert()
      shapeMesh(m, restore, (p) => {
        p.applyMatrix4(m.matrix)
        p.x *= side
        p.sub(centre)
        const x = p.dot(along),
          y = p.dot(across),
          z = p.dot(normal)
        const central =
          m.name.startsWith('fixed__17720') ||
          m.name.startsWith('fixed__15731') ||
          (x > -0.039 && x < 0.139 && z < 0.013)
        if (central)
          locate(
            p,
            0.054 + (x - 0.067) * 0.744,
            0.022 + (y - 0.005) * 0.744,
            -0.035 + (z + 0.029) * 0.744,
            side,
          )
        else locate(p, x * 0.887, 0.027 + (y - 0.027) * 0.882, z - 0.008, side)
        p.applyMatrix4(inverse)
      })
    }
  }
}
