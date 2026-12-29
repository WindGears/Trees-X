import { Solid } from './solid'
import { course, type Course } from './scale'
import type { Kit } from './kit'
import type { Note } from './register'

export const capo = -1.188,
  plateTop = 1.322
export const deckTop = (i: number) => (i < 20 ? 1.357 : 1.334)
const endRun = 0.068
export const hitch = (c: Course) => c.x + endRun

// A course is one speaking pitch (1, 2 or 3 wires). No note synthesis.
// Its copper wrap or steel core remains a continuous solid across the bridge.
export function stringing(kit: Kit, note: Note) {
  const s = new Solid(),
    heads = new Solid(),
    c = course(note.i)
  const { y, r, count, space, at } = c
  const mount = deckTop(c.i),
    metal = c.bass ? 'copper' : 'wire'
  const end = hitch(c)
  for (let k = 0; k < count; k++) {
    const side = k - (count - 1) / 2
    const dz = side * space
    const z = at(capo) + side * 0.0048,
      pin = -1.214 - k * 0.028
    const collar = 0.00227
    heads.rod([pin, mount + 0.00036, z], [pin, y + 0.0105, z], 0.00184, 'steel', 10)
    heads.rod([pin, mount + 0.00036, z], [pin, mount + 0.0032, z], 0.003, 'brass', 12)
    heads.box(
      pin - 0.00158,
      y + 0.008,
      z - 0.00158,
      pin + 0.00158,
      y + 0.015,
      z + 0.00158,
      'iron',
      0.0003,
    )
    for (let k = 0; k < 3; k++) {
      const h = y - k * 0.00138
      heads.rod([pin, h - 0.00061, z], [pin, h + 0.00062, z], collar, metal, 10)
    }
    s.rod([pin + collar + 0.00035, y, z], [capo + 0.0001, y, at(capo) + dz], r * 0.81, 'wire', 7)
    s.rod([capo, y, at(capo) + dz], [end, y, at(end) + dz], r, metal, c.bass ? 10 : 7)
    s.rod(
      [end, plateTop + 0.00035, at(end) + dz],
      [end, y + 0.0028, at(end) + dz],
      Math.min(0.00079, r * 1.4),
      'steel',
      7,
    )
  }
  kit.solid(note.slot.tuning, 'tuning', heads)
  kit.solid(note.slot.strings, 'course', s)
}
