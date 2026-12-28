import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3 } from 'three'
import sharp from 'sharp'

// Local orthographic diagnostic plates. No canvas, network access, glTF
// materials, texture maps or renderer. Every point comes from the same
// transformed triangles as the corresponding product. Use false colours
// to separate surfaces that are hard to distinguish against dark finishes.
const field = [32, 34, 36]
const steel = [200, 215, 222],
  iron = [136, 157, 169],
  brass = [233, 190, 118]
const colours = {
  iron,
  brass,
  steel,
  goldChrome: brass,
  chrome: steel,
  enamel: [85, 159, 150],
  shellNickel: steel,
  keys: [96, 124, 145],
  rubber: [113, 140, 145],
  ribbon: [115, 124, 142],
  goldEdge: [245, 206, 128],
  red: [202, 83, 61],
}
const unit = (v) => new Vector3(...v).normalize()

export function snapshot(objects) {
  const out = []
  const p = new Vector3()
  const box = new Box3()
  let faces = 0,
    zeroArea = 0,
    area = 0
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  for (const mesh of objects) {
    const {
      attributes: { position: xyz },
      index,
    } = mesh.geometry
    const count = index?.count ?? xyz.count
    assert.ok(count > 0 && count % 3 === 0, mesh.name)
    const coords = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(xyz, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
      box.expandByPoint(p)
      p.toArray(coords, i * 3)
      if (i % 3 === 0) a.copy(p)
      if (i % 3 === 1) b.copy(p)
      if (i % 3 === 2) {
        const size = b.sub(a).cross(c.copy(p).sub(a)).length() / 2
        area += size
        if (size < 1e-15) zeroArea++
      }
    }
    faces += count / 3
    const name = mesh.material.name
    out.push({
      coords,
      colour: colours[name] ?? (name.startsWith('decal') ? [251, 237, 189] : steel),
    })
  }
  const extent = box.getSize(new Vector3())
  assert.ok(!box.isEmpty() && Number.isFinite(area) && area > 0)
  return { surfaces: out, faces, area, zeroArea, box, extent, center: box.getCenter(new Vector3()) }
}
export function viewOf(item) {
  const { x, y, z } = item.extent
  if (y < 0.26 * Math.max(x, z)) return x >= z ? [0.42, 1, 0.84] : [0.89, 1, 0.32]
  if (y > Math.max(x, z) * 1.9) return [0.72, 0.31, 1]
  if (x > z * 2.1) return [0.31, 0.55, 1]
  return z > x * 1.65 ? [1, 0.46, 0.31] : [0.65, 0.65, 1]
}
const screen = new Vector3()
function projection(entries, dir, w, h, detail) {
  const camera = unit(dir)
  let right = unit(Math.abs(camera.y) > 0.999 ? [0, 0, -1] : [0, 1, 0])
    .cross(camera)
    .normalize()
  let up = camera.clone().cross(right)
  // Keep elongated rods legible by aligning their largest span with the
  // long dimension of the image, retaining the object's actual proportions.
  const delta = entries[0].extent
  if (!detail && entries.length === 1 && delta.y > 2.45 * Math.max(delta.x, delta.z)) {
    const temp = up
    up = right.negate()
    right = temp
  }
  const matrix = new Matrix4().makeBasis(right, up, camera).transpose()
  const box = new Box3()
  const pieces = []
  for (const [j, entry] of entries.entries())
    for (const part of entry.surfaces) {
      const coords = new Float32Array(part.coords.length)
      for (let i = 0; i < coords.length; i += 3) {
        screen.fromArray(part.coords, i).applyMatrix4(matrix)
        screen.toArray(coords, i)
        box.expandByPoint(screen)
      }
      pieces.push({
        coords,
        primary: j === 0,
        color: entries.length === 1 ? part.colour : j === 0 ? [251, 178, 83] : [114, 133, 144],
      })
    }
  const extent = box.getSize(new Vector3()),
    center = box.getCenter(new Vector3())
  if (detail) center.copy(detail.focus).applyMatrix4(matrix)
  const scale = detail ? h / detail.span : 0.888 * Math.min(w / extent.x, h / extent.y)
  const x = w * 0.5 - scale * center.x,
    y = h * 0.5 + scale * center.y
  return { scale, x, y, pieces }
}

function draw(entries, dir, width, height, detail) {
  const { scale, x, y, pieces } = projection(entries, dir, width, height, detail)
  const size = width * height
  const z = new Float32Array(size).fill(-Infinity)
  const body = new Uint8Array(size)
  const target = new Uint8Array(size)
  const rgb = Buffer.alloc(size * 3)
  const a = new Vector3(),
    e = new Vector3(),
    f = new Vector3(),
    n = new Vector3()
  const light = unit([-0.45, 0.9, 0.66]),
    shine = unit([-0.4, 0.69, 1])
  for (const { coords, color, primary } of pieces) {
    for (let i = 0; i < coords.length; i += 9) {
      a.fromArray(coords, i)
      e.fromArray(coords, i + 3).sub(a)
      f.fromArray(coords, i + 6).sub(a)
      n.crossVectors(e, f).normalize()
      if (Math.abs(n.z) < 1e-9) continue
      if (n.z < 0) n.negate()
      const shade = 0.48 + 0.43 * Math.max(0, n.dot(light)) + 0.14 * n.z
      const spec = 34 * Math.max(0, n.dot(shine)) ** 24
      const x0 = x + a.x * scale,
        y0 = y - a.y * scale
      const bx = e.x * scale,
        by = -e.y * scale,
        cx = f.x * scale,
        cy = -f.y * scale
      const loX = Math.ceil(x0 + Math.min(0, bx, cx)),
        loY = Math.ceil(y0 + Math.min(0, by, cy))
      const hiX = Math.floor(x0 + Math.max(0, bx, cx)),
        hiY = Math.floor(y0 + Math.max(0, by, cy))
      const det = bx * cy - by * cx
      for (let yy = Math.max(0, loY); yy <= Math.min(hiY, height - 1); yy++)
        for (let xx = Math.max(0, loX); xx <= Math.min(hiX, width - 1); xx++) {
          const u = ((xx - x0) * cy - (yy - y0) * cx) / det,
            v = ((yy - y0) * bx - (xx - x0) * by) / det
          if (u < 0 || v < 0 || u + v > 1.000001) continue
          const pixel = yy * width + xx
          if (primary) target[pixel] = 1
          const depth = a.z + e.z * u + f.z * v
          if (depth < z[pixel]) continue
          z[pixel] = depth
          body[pixel] = primary ? 2 : 1
          for (let k = 0; k < 3; k++) rgb[3 * pixel + k] = Math.min(255, shade * color[k] + spec)
        }
    }
  }
  let pixels = 0,
    visible = 0
  const neighbours = [-width, 1, width, -1, -width - 1, -width + 1, width - 1, width + 1]
  for (let i = 0; i < size; i++) {
    if (!body[i]) {
      for (let k = 0; k < 3; k++) rgb[3 * i + k] = field[k]
      continue
    }
    if (target[i]) pixels++
    if (body[i] === 2) visible++
    if (target[i] && body[i] === 1) {
      // Hidden portions of a selected component have a hatched overlay.
      const weight = (Math.floor(i / width) + (i % width)) % 16 < 7 ? 0.65 : 0.22
      for (let k = 0; k < 3; k++)
        rgb[3 * i + k] = rgb[3 * i + k] * (1 - weight) + weight * [240, 180, 111][k]
      continue
    }
    const val = z[i]
    let occlusion = 0
    for (const j of neighbours) {
      if ((z[i + j] - val) * scale > 2) occlusion += 0.059
      if ((z[i + j * 5] - val) * scale > 6) occlusion += 0.032
      if ((z[i + j * 15] - val) * scale > 16) occlusion += 0.021
    }
    for (let k = 0; k < 3; k++) rgb[3 * i + k] *= Math.max(0.29, 1 - occlusion)
  }
  return { rgb, pixels, visible }
}
async function detailSheet(parts, main, details) {
  const width = 1008,
    height = 630
  const image = async (data, w, h, out) =>
    sharp(data, { raw: { width: w, height: h, channels: 3 } })
      .resize(out)
      .png()
      .toBuffer()
  const panels = [{ input: await image(main, 1680, 630, width), left: 0, top: 0 }]
  for (const [i, detail] of details.entries()) {
    const { rgb, pixels } = draw(parts, detail.dir, 1004, 494, detail)
    assert.ok(pixels > 0, detail.title)
    const left = i * 506,
      top = 383
    const title = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="502" height="247"><rect x="13" y="12" width="133" height="31" rx="4" fill="#182125"/><text x="23" y="33" font-family="Microsoft YaHei,sans-serif" font-size="16" fill="#cde2e7">' +
        detail.title +
        '</text></svg>',
    )
    panels.push({ input: await image(rgb, 1004, 494, 502), left, top }, { input: title, left, top })
  }
  return sharp({ create: { width, height, channels: 3, background: '#455152' } }).composite(panels)
}

export async function plate(path, parts, view = viewOf(parts[0]), details = []) {
  const width = 1680,
    height = details.length ? 630 : 1050
  let result = draw(parts, view, width, height)
  if (result.pixels < 180) {
    view = [0.367, 1, 0.953]
    result = draw(parts, view, width, height)
  }
  assert.ok(result.pixels > 0, path + ' invisible')
  const rendered = details.length
    ? await detailSheet(parts, result.rgb, details)
    : sharp(result.rgb, { raw: { width, height, channels: 3 } }).resize(1008)
  await rendered.webp({ quality: 89 }).toFile(path)
  return {
    view,
    details: details.map((d) => d.title),
    coverage: result.pixels,
    exposed: result.visible,
  }
}
