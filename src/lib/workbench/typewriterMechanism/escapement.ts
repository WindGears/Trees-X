import { ExtrudeGeometry, Path, Shape, Vector3, MathUtils } from 'three'
import { rotation, X, type Kit } from './kit'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)
const axial = rotation(X, Math.PI / 2)
export const pitch = 0.085
export const teeth = 16
const repeat = (2 * Math.PI) / teeth
const pitchRadius = pitch / repeat
const pitchY = 3.217
const shaftY = pitchY - pitchRadius
const drumRadius = 0.332
const drumX = -0.564
const drumY = 2.582
const bandY = drumY + drumRadius + 0.004
const hookX = 0.795
const bandZ = -2.867

function rim(s: Shape, a: number, r: number, side: number) {
  s.lineTo(Math.cos(a) * r - Math.sin(a) * side, Math.sin(a) * r + Math.cos(a) * side)
}

function cutWheel(r: number, escape: boolean) {
  const profile = new Shape()
  const base = r - 0.027
  // Tooth at twelve o'clock is centred on a rack space. A working pitch
  // with flank clearance is used instead of interlocking square blocks.
  for (let i = 0; i < teeth; i++) {
    const a = i * repeat + (escape ? repeat / 2 : 0)
    if (i === 0) profile.moveTo(Math.cos(a - repeat / 2) * base, Math.sin(a - repeat / 2) * base)
    if (escape) {
      rim(profile, a, base, -0.018)
      rim(profile, a, r + 0.009, 0.002)
      rim(profile, a, r + 0.009, 0.012)
      rim(profile, a, base, 0.017)
    } else {
      rim(profile, a, base, -0.025)
      rim(profile, a, r + 0.018, -0.0105)
      rim(profile, a, r + 0.018, 0.0105)
      rim(profile, a, base, 0.025)
    }
    rim(profile, a + repeat / 2, base, 0)
  }
  profile.closePath()
  const bore = new Path()
  bore.absarc(0, 0, escape ? 0.038 : 0.022, 0, Math.PI * 2)
  profile.holes.push(bore)
  if (escape) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      const hole = new Path()
      hole.absarc(0.093 * Math.cos(a), 0.093 * Math.sin(a), 0.031, 0, Math.PI * 2)
      profile.holes.push(hole)
    }
  }
  const depth = escape ? 0.042 : 0.081
  return new ExtrudeGeometry(profile, { depth, bevelEnabled: false, curveSegments: 12 }).translate(
    0,
    0,
    -depth / 2,
  )
}

function cutRack() {
  const s = new Shape()
  const l = 8 * pitch
  s.moveTo(-l, 0.069)
  s.lineTo(-l, 0.027)
  for (let i = -8; i < 8; i++) {
    const center = (i + 0.5) * pitch
    s.lineTo(center - 0.026, 0.027)
    s.lineTo(center - 0.011, -0.018)
    s.lineTo(center + 0.011, -0.018)
    s.lineTo(center + 0.026, 0.027)
  }
  s.lineTo(l, 0.027)
  s.lineTo(l, 0.069)
  s.closePath()
  return new ExtrudeGeometry(s, { depth: 0.072, bevelEnabled: false }).translate(0, 0, -0.036)
}

function indexMechanism(kit: Kit) {
  const rack = kit.replace(502, at(5 * pitch, pitchY, -2.67))
  kit.add(rack, kit.geometry('rack', cutRack), 'steel', at(0, 0, 0))
  for (const x of [-0.597, 0, 0.597]) {
    kit.block(rack, 'iron', at(x, 0.076, 0), 0.086, 0.019, 0.1)
    kit.pin(rack, 'brass', at(x, 0.052, 0.042), 0.012, 0.024, axial)
  }
  const drive = kit.replace(503, at(0, shaftY, -2.67))
  kit.add(
    drive,
    kit.geometry('feed-wheel', () => cutWheel(pitchRadius, false)),
    'brass',
    at(0, 0, 0),
  )
  kit.pin(drive, 'steel', at(0, 0, 0.022), 0.034, 0.304, axial)
  kit.pin(drive, 'goldChrome', at(0, 0, -0.052), 0.057, 0.019, axial)

  const bearing = kit.replace(504, at(0, shaftY, -2.764))
  const h = kit.geometry('index-bore', () => {
    const s = new Shape(),
      hole = new Path()
    s.moveTo(-0.099, -0.464)
    s.lineTo(-0.099, 0)
    s.absarc(0, 0, 0.099, Math.PI, 0, true)
    s.lineTo(0.099, -0.464)
    s.closePath()
    hole.absarc(0, 0, 0.039, 0, 2 * Math.PI)
    s.holes.push(hole)
    return new ExtrudeGeometry(s, {
      depth: 0.054,
      bevelEnabled: false,
      curveSegments: 24,
    }).translate(0, 0, -0.027)
  })
  kit.add(bearing, h, 'iron', at(0, 0, 0))
  kit.block(bearing, 'steel', at(0, -0.438, 0.114), 0.158, 0.036, 0.311)
  for (const sign of [-1, 1])
    kit.block(bearing, 'brass', at(sign * 0.029, -0.37, 0.236), 0.022, 0.115, 0.073)
  const wheel = kit.replace(505, at(0, shaftY, -2.528))
  kit.add(
    wheel,
    kit.geometry('escape-wheel', () => cutWheel(0.173, true)),
    'steel',
    at(0, 0, 0),
  )
  const stop = kit.replace(506, at(0, shaftY - 0.157, -2.528))
  kit.block(stop, 'goldChrome', at(0, -0.098, 0), 0.024, 0.196, 0.035)
  kit.block(stop, 'iron', at(0, -0.082, 0), 0.064, 0.046, 0.051)
  kit.pin(stop, 'steel', at(0, -0.082, 0.029), 0.012, 0.011, axial)
  return { drive, wheel, stop, rack }
}

function drawband(kit: Kit) {
  const drum = kit.replace(507, at(drumX, drumY, bandZ))
  const rim = kit.geometry('spring-drum', () => {
    const s = new Shape(),
      bore = new Path()
    s.absarc(0, 0, drumRadius, 0, Math.PI * 2)
    bore.absarc(0, 0, 0.036, 0, Math.PI * 2)
    s.holes.push(bore)
    return new ExtrudeGeometry(s, {
      depth: 0.087,
      bevelEnabled: false,
      curveSegments: 36,
    }).translate(0, 0, -0.0435)
  })
  kit.add(drum, rim, 'iron', at(0, 0, 0))
  for (const sign of [-1, 1]) {
    const g = kit.geometry('drum-flange', () => {
      const s = new Shape(),
        hole = new Path()
      s.absarc(0, 0, 0.345, 0, Math.PI * 2)
      hole.absarc(0, 0, 0.036, 0, Math.PI * 2)
      s.holes.push(hole)
      for (let i = 0; i < 6; i++) {
        const p = (i * Math.PI) / 3,
          cut = new Path()
        cut.absarc(0.206 * Math.cos(p), 0.206 * Math.sin(p), 0.081, 0, Math.PI * 2)
        s.holes.push(cut)
      }
      return new ExtrudeGeometry(s, {
        depth: 0.011,
        bevelEnabled: false,
        curveSegments: 20,
      }).translate(0, 0, -0.0055)
    })
    kit.add(drum, g, 'brass', at(0, 0, 0.049 * sign))
    kit.pin(drum, 'steel', at(0.104, 0, 0.06 * sign), 0.018, 0.016, axial)
  }
  const band = kit.replace(508, at(drumX, bandY, bandZ))
  kit.block(band, 'ribbon', at(0.5, 0, 0), 1, 0.005, 0.058)
  const hook = kit.replace(509, at(hookX, bandY, bandZ))
  kit.block(hook, 'iron', at(0.028, 0.181, 0), 0.049, 0.371, 0.064)
  kit.block(hook, 'steel', at(0.025, 0.37, 0), 0.092, 0.028, 0.084)
  kit.pin(hook, 'brass', at(0.033, 0, 0), 0.028, 0.091, axial)
  return { drum, band, hook }
}

export function buildIndex(kit: Kit) {
  const { rack, drive, wheel, stop } = indexMechanism(kit)
  const { drum, band, hook } = drawband(kit)
  const setLength = (d: number) => {
    band.scale.x = hookX - drumX - d
  }
  setLength(0)
  return (columns: number, escaped: number) => {
    const d = columns * pitch
    rack.position.x -= d
    drive.rotateZ(columns * repeat)
    wheel.rotateZ(escaped * repeat)
    const fraction = Math.abs(escaped - Math.round(escaped))
    stop.position.y -= 0.034 * MathUtils.smoothstep(fraction, 0, 0.128)
    drum.rotateZ(d / drumRadius)
    hook.position.x -= d
    setLength(d)
  }
}
