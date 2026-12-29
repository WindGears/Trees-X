import type { GlbSource, ProductPresentation } from './types'

export function isPianoBundle(source: GlbSource) {
  const b = source.bundle
  return (
    source.adapter === 'piano-v1' &&
    b.id === 'kimi-piano' &&
    b.version === 1 &&
    b.sha256 === 'fdb2cc50cbee9b677c23aa677553742292f087db19a1d7172b3daab04268df06'
  )
}

// The old photographic catalog and new study use the same GLB. A new
// side-view preset belongs only to the calibrated presentation. Never mix
// the old outline captions with the new component addresses in a saved DB.
export function hasPianoStudy(p?: ProductPresentation) {
  return (
    !!p &&
    p.source.kind === 'glb' &&
    isPianoBundle(p.source) &&
    p.views.some((v) => v.id === 'piano-key-action')
  )
}

const sustainParts = new Set([
  'piano-part-717',
  'piano-part-718',
  'piano-part-758',
  'piano-part-814',
])
export function isSustainPart(name: string) {
  return sustainParts.has(name)
}
export const pedalStart = 5.91,
  pedalPeak = 6,
  pedalEnd = 6.18

const structural = new Set([
  0, 3, 7, 17, 18, 34, 37, 67, 87, 90, 102, 103, 105, 106, 118, 132, 142, 157, 240, 421, 422, 423,
  425, 428, 431, 432, 433, 434, 435, 436, 462, 465, 466, 533, 534, 584, 651, 673, 675, 678, 679,
  680, 683, 684, 709, 710, 717, 718, 719, 721, 723, 724, 725, 726, 756, 757, 758, 759, 760, 809,
  811, 814, 817, 818, 820,
])
export function isNotePart(name: string) {
  const id = Number(name.slice(11))
  return /^piano-part-\d{3}$/.test(name) && id < 823 && !structural.has(id)
}
export const chainStart = 0.68,
  chainPeak = 1,
  chainEnd = chainStart + (chainPeak - chainStart) / 0.422
