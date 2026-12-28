import { Mesh, MeshStandardMaterial, Quaternion, Vector3, type Group } from 'three'
import { openLiner, type Opening } from './cutShell'
import { shapeMesh } from './shapeMesh'
import { ring, TurnedSurface } from './wheelSurface'

function fillerCap(root: Group, restore: (() => void)[]) {
  const receiver = root.getObjectByName('ReventonPart__fuel_cap')
  if (!receiver) throw new Error('缺少加油口握柄')
  // The original presents a flat handle above an open filler neck. Close the
  // centre with a separate turned plug and a stepped lip inside the six screws.
  const section = new TurnedSurface()
  const origin = new Vector3()
  let last = ring(origin, -0.032, 0.035, 40)
  section.end(last, [], false)
  for (const [x, r] of [
    [-0.019, 0.035],
    [-0.016, 0.047],
    [-0.012, 0.05],
    [-0.006, 0.05],
    [-0.003, 0.044],
  ] as const) {
    const next = ring(origin, x, r, 40)
    section.join(last, next)
    last = next
  }
  section.end(last, [], true)
  const geometry = section.geometry(1)
  geometry.applyQuaternion(
    new Quaternion().setFromUnitVectors(
      new Vector3(1, 0, 0),
      new Vector3(0.733, 0.677, 0.049).normalize(),
    ),
  )
  geometry.translate(0.692, 0.872, 0.402)
  const material = new MeshStandardMaterial({
    name: 'Filler cap',
    color: 0x676b72,
    metalness: 0.82,
    roughness: 0.31,
  })
  const cap = new Mesh(geometry, material)
  cap.castShadow = cap.receiveShadow = true
  cap.name = 'fitted__fillerCap'
  receiver.add(cap)
  restore.push(() => {
    cap.removeFromParent()
    geometry.dispose()
    material.dispose()
  })
}

const both = (x: number, end: number, y: number, h: number, z: number, back: number): Opening[] => [
  [x, end, y, h, z, back],
  [-end, -x, y, h, z, back],
]
// A single, unbroken plane originally sealed each wheel house across the
// shafts, links and shock mounts. Open only the inboard panel of each arch.
const wheelHouse = [
  [-0.081, 0.081, 0.205, 0.305, 1.453, 1.568] as const,
  ...both(0.397, 0.486, 0.127, 0.647, -1.937, -1.385),
  ...both(0.397, 0.486, 0.134, 0.513, 0.756, 1.382),
  ...both(0.39, 0.52, 0.447, 0.589, 0.901, 1.154),
]
const engineTray = both(0.112, 0.537, 0.23, 0.585, 0.753, 1.362)
const tailReturn = [
  ...both(0.329, 1.033, 0.247, 0.747, 1.324, 1.985),
  [-0.344, 0.344, 0.62, 0.758, 1.332, 1.966] as const,
]
export function fitLiners(model: Group, restore: (() => void)[]) {
  function get(name: string, faces: number) {
    const m = model.getObjectByName(name)
    if (!(m instanceof Mesh) || m.geometry.index?.count !== faces * 3)
      throw new Error('内衬或安装面源边界变更 ' + name)
    return m
  }
  openLiner(get('fixed__15331__body__arch', 1060), wheelHouse, restore)
  openLiner(get('fixed__15023__body__arch', 68), engineTray, restore)
  openLiner(
    get('fixed__22636__body__arch', 220),
    [...engineTray, ...both(0.31, 0.39, 0.465, 0.585, 0.25, 0.683)],
    restore,
  )
  openLiner(get('fixed__15023__rear_bumper__back', 346), tailReturn, restore)
  // Tuck both forward hook ends under the lip without shifting the two
  // upper rails, louver seats or the attachment at the far end of each arm.
  const hooks = get('rear_cover_assembly__15023__leaf', 728)
  shapeMesh(hooks, restore, (v) => {
    const reach = Math.max(0, 0.48 - v.z)
    v.x = Math.sign(v.x) * (0.458 + (Math.abs(v.x) - 0.458) * 0.63 - reach * 0.304)
    v.y = 0.385 + (v.y - 0.385) * 0.47
    v.z = 0.48 - reach * 0.31
  })
  // The two inner collector shells run below the forward rear wishbone
  // pivots. Keep the upstream connection in place.
  const collectors = model.getObjectByName('ReventonPart__v12_plumbing')
  for (const child of collectors?.children ?? [])
    if (child instanceof Mesh && !child.name.endsWith('__outlet'))
      shapeMesh(child, restore, (v) => {
        v.y -= 0.05 * Math.min(1, Math.max(0, (v.z - 0.733) / 0.128))
        // Route the open ends around the bank and above the half-shafts.
        const tip = Math.min(1, Math.max(0, (v.z - 0.858) / 0.09))
        v.x += Math.sign(v.x) * tip * 0.048
        v.y += 0.007 * tip - 0.027 * Math.max(0, 1 - Math.abs(v.z - 0.894) / 0.047)
      })
  // The sculpted finisher is attached to the bumper. The outlet stays
  // with the exhaust and needs clearance along the full withdrawal path.
  const outlet = get('fixed__15023__v12_plumbing__outlet', 1814)
  shapeMesh(outlet, restore, (v) => {
    const blend = Math.min(1, Math.max(0, (v.z - 1.634) / 0.049))
    const axis = 0.309 + 0.43 * (v.z - 1.711) - outlet.position.y
    v.x *= 1 - 0.06 * blend
    v.y += blend * ((axis - v.y) * 0.39 - 0.009)
  })
  // The duct mouths and the small heat shield over the finisher shared
  // coplanar triangles with their mounts. Seat them just behind the lip.
  const ductMouths = get('fixed__15023__front_bumper', 284)
  shapeMesh(ductMouths, restore, (v) => {
    v.z += 0.0006
  })
  const back = get('fixed__15023__rear_bumper__panel', 304)
  shapeMesh(back, restore, (v) => {
    if (
      Math.abs(v.x) < 0.065 &&
      v.z > 1.789 &&
      v.z < 1.86 &&
      v.y + back.position.y > 0.404 &&
      v.y + back.position.y < 0.452
    )
      v.y += 0.0006
  })
  const tail = model.getObjectByName('fixed__20159__rear_bumper')
  if (tail instanceof Mesh)
    shapeMesh(tail, restore, (v) => {
      const x = Math.abs(v.x)
      if (x > 0.75 && x < 0.9 && v.y > -0.03 && v.z > 1.57)
        v.y -= 0.004 * Math.min(1, (v.y + 0.03) * 20)
    })
  // Ease the front edge of the two plenum fittings over the cam covers.
  const plenum = get('fixed__20904__v12_intake', 9164)
  shapeMesh(plenum, restore, (v) => {
    v.y += 0.004 * Math.min(1, Math.max(0, (0.197 - v.z) / 0.044))
  })
  const clamp = get('fixed__18029__v12_intake', 25230)
  shapeMesh(clamp, restore, (v) => {
    if (Math.abs(v.x) > 0.234 && v.z < 0.21) v.x -= Math.sign(v.x) * 0.0015
  })
  const lead = get('fixed__21384__v12_block__feed', 344)
  shapeMesh(lead, restore, (v) => {
    const t = Math.min(1, Math.max(0, (v.y + 0.066) / 0.17))
    v.x -= 0.138 * t * t * (3 - 2 * t)
    v.x -= 0.082 * Math.max(0, Math.min(1, (0.601 - v.y - lead.position.y) / 0.052))
  })
  for (const side of ['left', 'right']) {
    // Recess the small fasteners next to the moving longitudinal rail.
    const fasteners = get('fixed__16262__engine_shroud_' + side, side === 'left' ? 1728 : 1344)
    shapeMesh(fasteners, restore, (v) => {
      if (v.z > 0.672 && v.z < 0.718) v.x += Math.sign(v.x) * 0.0045
    })
    const duct = model.getObjectByName('fixed__15023__engine_shroud_' + side)
    if (duct instanceof Mesh)
      shapeMesh(duct, restore, (v) => {
        if (Math.abs(v.x) < 0.335 && v.z > 0.177 && v.z < 0.692 && v.y > 0.124 && v.y < 0.27)
          v.x += Math.sign(v.x) * (0.335 - Math.abs(v.x)) * 0.65
      })
  }
  // Leave the hinges and latch in the chassis. The removable tub and its
  // vents have a shared fit within the narrow gap between the struts.
  const tub = model.getObjectByName('ReventonPart__front_bay')
  for (const child of tub?.children ?? [])
    if (child instanceof Mesh)
      shapeMesh(child, restore, (v) => {
        v.x *= 0.905
        v.y = (v.y + 0.065) * 0.94 - 0.098
        v.z = -2.11848 + (v.z + 2.13) * 0.748
      })
  fillerCap(model, restore)
}
