import { MathUtils, Vector3, type Mesh } from 'three'
import { type Kit } from './kit'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)
const center = at(0, 3.61, -2.191)
const ink = 0.077,
  depth = 0.004
const guide = 0.19
const shoulder = 1.15
const span = shoulder - guide

// The fork raises only the central bridge. The two straight leads feed from
// fixed guides at each side. A shear on each lead keeps its ends attached.
// No texture upload, vertex mutation or new geometry during a keystroke.
export function buildRibbon(kit: Kit) {
  const strip = kit.replace(112, center)
  const fork = kit.replace(113, at(0, center.y, center.z + 0.047))
  const leads: { mesh: Mesh; sign: number; y: number }[] = []
  const ends: Mesh[] = []
  // The fork slides vertically inside a stationary channel behind the
  // centre of the segment. Local counter-motion holds the shoe on its
  // seat during a stroke; the complete unit lifts out when disassembled.
  const shoe = [
    kit.block(fork, 'iron', at(0, -0.602, 0.033), 0.104, 0.56, 0.023),
    kit.block(fork, 'iron', at(0, -1.002, 0.033), 0.049, 0.286, 0.023),
    kit.block(fork, 'steel', at(0, -1.219, 0.033), 0.038, 0.175, 0.023),
    kit.block(fork, 'brass', at(0, -1.315, 0.061), 0.018, 0.026, 0.066),
    ...[-1, 1].map((sign) =>
      kit.block(fork, 'brass', at(sign * 0.044, -0.579, 0.002), 0.029, 0.423, 0.046),
    ),
  ].map((mesh) => {
    kit.moving(mesh)
    return { mesh, y: mesh.position.y }
  })

  kit.block(fork, 'chrome', at(0, -0.133, 0), 0.406, 0.024, 0.021, undefined, 0.005)
  kit.block(fork, 'steel', at(0, -0.487, 0), 0.049, 0.697, 0.019)
  for (const sign of [-1, 1]) {
    kit.block(fork, 'chrome', at(sign * guide, -0.017, 0), 0.02, 0.258, 0.021, undefined, 0.005)
    kit.pin(fork, 'iron', at(sign * guide, 0.015, -0.029), 0.012, 0.195)
    kit.block(fork, 'goldChrome', at(sign * guide, 0.111, -0.015), 0.027, 0.016, 0.048)
  }
  for (const upper of [true, false]) {
    const y = (upper ? 1 : -1) * ink * 0.5
    const mat = upper ? 'ribbon' : 'red'
    kit.block(strip, mat, at(0, y, 0), 2 * guide, ink, depth)
    for (const sign of [-1, 1]) {
      const mesh = kit.block(strip, mat, at(sign * (guide + span / 2), y, 0), span, ink, depth)
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      mesh.userData.flexibleLead = true
      leads.push({ mesh, sign, y })
      const corner = 1.65
      const run = kit.block(
        strip,
        mat,
        at((sign * (shoulder + corner)) / 2, y - 0.73, 0),
        corner - shoulder,
        ink,
        depth,
      )
      run.matrixAutoUpdate = false
      run.updateMatrix()
      run.matrix.elements[1] = -1.46 * sign
      run.userData.flexibleLead = true
      const tangent = kit.block(strip, mat, at(sign * 2.462, y - 1.46, 0.4055), depth, ink, 0.811)
      tangent.matrixAutoUpdate = false
      tangent.updateMatrix()
      tangent.userData.flexibleLead = true
      const base = kit.block(
        strip,
        mat,
        at(sign * (corner + 2.462) * 0.5, y - 1.46, 0),
        2.462 - corner,
        ink,
        depth,
      )
      base.matrixAutoUpdate = false
      base.updateMatrix()
      base.userData.flexibleLead = true
      ends.push(run, tangent, base)
    }
  }
  return (hit: number) => {
    const lift = 0.19 * MathUtils.smoothstep(hit, 0.56, 0.94)
    for (const { mesh, y } of shoe) {
      mesh.position.y = y - lift
      mesh.updateMatrix()
    }
    strip.position.y += lift
    fork.position.y += lift
    for (const { mesh, sign, y } of leads) {
      mesh.matrix.elements[1] = -sign * lift
      mesh.matrix.elements[13] = y - lift / 2
      mesh.matrixWorldNeedsUpdate = true
    }
    for (const mesh of ends) {
      mesh.matrix.elements[13] = mesh.position.y - lift
      mesh.matrixWorldNeedsUpdate = true
    }
  }
}
