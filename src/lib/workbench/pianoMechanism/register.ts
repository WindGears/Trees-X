import type { PianoPart } from '../pianoRig'

export const keyCount = 88,
  damperCount = 71,
  whitePitch = 1.76 / 52
const pitchClasses = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
export const breaks = [0, 20, 35, 53, 71, 88]
export const isBlack = (i: number) => [1, 3, 6, 8, 10].includes((i + 21) % 12)
export function pitch(i: number) {
  const n = i + 21
  return pitchClasses[n % 12]! + String(Math.floor(n / 12) - 1)
}

// Stable CAD-study assignments for the recovered bundle only. These are new
// roles for existing *addresses*, not identifications of the photo outlines.
export function register(parts: readonly PianoPart[]) {
  if (
    parts.length !== 823 ||
    parts.some((a, i) => a.node !== 'piano-part-' + String(i).padStart(3, '0'))
  )
    throw Error('钢琴建模索引不匹配')
  function series(prefix: string, outline = false) {
    return parts
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.id.startsWith(prefix) && (!outline || p.layer === 'unknown'))
      .sort(({ p: a }, { p: b }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((o) => o.i)
  }
  const unassigned = (prefix: string) => series(prefix + '-AUTO-', true)
  const white = series('KEY-WHITE-'),
    black = series('KEY-BLACK-'),
    timber = series('KEY-WOOD-')
  const slim = series('F')
  const wires = [...series('WIRE-LOOP-'), ...unassigned('R'), ...unassigned('S').slice(0, 2)]
  const spare = [
    ...slim.slice(176),
    ...unassigned('A'),
    ...unassigned('X'),
    ...unassigned('C'),
    ...unassigned('M'),
    ...unassigned('S').slice(2),
  ]
  const bank = (prefix: string, pool: number[]) => {
    const starts = series(prefix)
    return Array.from({ length: keyCount }, (_, i) =>
      breaks.includes(i) ? starts.shift()! : pool.shift()!,
    )
  }
  const hammer = bank('BANK-H-', spare),
    wippen = bank('BANK-W-', spare)
  const damper = [...series('D1-'), ...series('D2-'), ...series('D3-')],
    under = unassigned('B')
  let w = 0,
    b = 0
  const notes = Array.from({ length: keyCount }, (_, i) => {
    const accidental = isBlack(i),
      face = accidental ? black[b++]! : white[w++]!
    const z = (w - (accidental ? 0 : 0.5) - 26) * whitePitch
    const slot = {
      key: timber[i]!,
      front: face,
      check: slim[i + 88]!,
      wippen: wippen[i]!,
      hammer: hammer[i]!,
      strings: wires[i]!,
      tuning: slim[i]!,
      damper: damper[i],
      under: under[i],
    }
    return { i, pitch: pitch(i), accidental, z, slot }
  })
  const fields = [
    'key',
    'front',
    'check',
    'wippen',
    'hammer',
    'strings',
    'tuning',
    'damper',
    'under',
  ] as const
  const used = new Map<number, { note: (typeof notes)[number]; field: (typeof fields)[number] }>()
  for (const note of notes)
    for (const field of fields) {
      const id = note.slot[field]
      if (note.i >= damperCount && (field === 'under' || field === 'damper')) continue
      if (id === undefined || !parts[id] || used.has(id))
        throw Error('钢琴音位映射无效 ' + note.pitch + ' ' + field)
      used.set(id, { field, note })
    }
  const rest = parts.flatMap((_, i) => (used.has(i) ? [] : [i]))
  if (
    spare.length ||
    w !== 52 ||
    b !== 36 ||
    rest.length !== 65 ||
    rest.some((i) => parts[i]!.layer === 'unknown')
  )
    throw Error('钢琴来源记录数量不匹配')
  return { notes, used, rest }
}
export type Register = ReturnType<typeof register>
export type Note = Register['notes'][number]
