import {
  BufferGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Shape,
  Vector2,
  Vector3,
} from 'three'
import { dimensions, type Kit, rotation, Y } from './kit'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)

// One continuous helix. The thread fades into the lead and shoulder. The
// previous set of detached chrome rings left gaps below the screw shank.
function thread() {
  const pos: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const around = 20,
    steps = 32
  for (let j = 0; j <= steps; j++) {
    const t = j / steps
    for (let i = 0; i <= around; i++) {
      const u = i / around,
        theta = u * 2 * Math.PI
      const phase = t * 4 - u
      const ridge = 1 - 2 * Math.abs(phase - Math.round(phase))
      const taper = Math.min(1, t * 8, (1 - t) * 8)
      const r = 0.804 + 0.171 * taper * ridge - 0.164 * Math.max(0, 1 - t * 12)
      pos.push(r * Math.cos(theta), t - 1, r * Math.sin(theta))
      uv.push(u, t)
      if (j < steps && i < around) {
        const a = j * (around + 1) + i,
          b = a + around + 1
        indices.push(a, b, b + 1, a, b + 1, a + 1)
      }
    }
  }
  for (const j of [0, steps]) {
    const center = pos.length / 3
    pos.push(0, j / steps - 1, 0)
    uv.push(0.5, 0.5)
    for (let k = 0; k < around; k++) {
      const i = j * (around + 1) + k
      indices.push(center, j === 0 ? i : i + 1, j === 0 ? i + 1 : i)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
function screw(kit: Kit, id: number, diameter: number) {
  const orig = kit.objects[id]!
  const n = kit.replace(id, orig.position, orig.quaternion)
  const r = diameter * 0.49
  const body = kit.geometry('thread', thread)
  const head = kit.geometry(
    'screw-head',
    () =>
      new LatheGeometry(
        [
          [0, 0],
          [0.9, 0],
          [1, 0.074],
          [1, 0.45],
          [0.974, 0.593],
          [0, 0.593],
        ].map(([x, y]) => new Vector2(x, y)),
        32,
      ),
  )
  const shoulder = kit.geometry('slotted-crest', () => {
    const s = new Shape()
    const alpha = Math.asin(0.107)
    s.absarc(0, 0, 0.956, alpha, Math.PI - alpha)
    s.closePath()
    return new ExtrudeGeometry(s, {
      depth: 0.314,
      curveSegments: 16,
      bevelSegments: 2,
      bevelSize: 0.022,
      bevelThickness: 0.059,
    }).rotateX(-Math.PI / 2)
  })
  const height = Math.min(r * 0.65, 0.058)
  kit.add(n, body, 'steel', at(0, 0.004, 0)).scale.set(r * 0.48, 0.119, r * 0.48)
  kit.add(n, head, 'steel', at(0, 0, 0)).scale.set(r, height, r)
  for (const a of [0, Math.PI]) {
    kit.add(n, shoulder, 'steel', at(0, height * 0.611, 0), rotation(Y, a)).scale.set(r, height, r)
  }
}

export function fitHardware(kit: Kit) {
  for (const p of kit.ordered) {
    if (
      p.group === 'hardware' &&
      (p.name?.startsWith('Slotted screw') || p.family === 'frame-fastener')
    ) {
      const head = kit.objects[p.id]!
      const d = dimensions(head).getSize(new Vector3()).x
      screw(kit, p.id, Math.round(d * 1000) / 1000)
    }
    if (p.family === 'ring-seat') {
      const orig = kit.objects[p.id]!
      const span = dimensions(orig).getSize(new Vector3())
      const n = kit.replace(p.id, orig.position, orig.quaternion)
      const g = kit.geometry(
        'cup-seat',
        () =>
          new LatheGeometry(
            [
              [0.48, 0],
              [0.925, 0],
              [0.99, 0.203],
              [0.99, 0.896],
              [0.9, 1],
              [0.869, 0.541],
              [0.48, 0.541],
              [0.429, 0.372],
              [0.429, 0.103],
              [0.48, 0],
            ].map(([x, y]) => new Vector2(x, y)),
            40,
          ),
      )
      kit.add(n, g, 'steel', at(0, 0, 0)).scale.set(span.x / 2, span.y, span.z / 2)
    }
  }
}
