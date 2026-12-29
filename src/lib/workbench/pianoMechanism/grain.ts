import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

// A single linear modulation map for all solid timbers. Non-timber faces
// address the neutral sample. Fine lines soften under minification.
export function grain() {
  const width = 512,
    height = 256
  const pixels = new Uint8Array(width * height * 4)
  let seed = 5671
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pi = Math.PI * 2
  for (let y = 0, i = 0; y < height; y++) {
    const b = (y / height) * pi
    const line = noise()
    for (let x = 0; x < width; x++) {
      const a = (x / width) * pi
      const w =
        0.58 * Math.sin(2 * a + 3 * b) +
        0.42 * Math.sin(a - 6 * b) +
        0.22 * Math.sin(4 * a + 11 * b)
      const ring = Math.abs(Math.sin(13 * b + w))
      const edge = Math.pow(ring, 14)
      const vein = (0.5 + 0.5 * Math.sin(85 * b + 2.7 * w)) ** 4
      const value = 232 - 43 * edge - 22 * vein + 13 * line + 13 * (noise() - 0.5)
      const raw = x < 6 && y < 6
      pixels[i++] = raw ? 255 : value
      pixels[i++] = raw ? 255 : value - 7 * edge
      pixels[i++] = raw ? 255 : value - 18 * edge
      pixels[i++] = 255
    }
  }
  const map = new DataTexture(pixels, width, height)
  map.name = 'piano-timber'
  map.channel = 1
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}
