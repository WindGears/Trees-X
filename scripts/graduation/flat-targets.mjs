import assert from 'node:assert/strict'
import { Vector3, Raycaster, Matrix4, Box3 } from 'three'
import { loadTS } from './stroke-geometry.mjs'

// The centres of a frame, a curved rod or a washer are often empty. Author
// the labels on the picked face, then repeat the pick through the public
// instance lookup with ALL other parts still present.
export async function flatTargets(source, rig, presentation) {
  const { instanceTypewriter } = await loadTS('typewriterInstances')
  const { root, nodes, parts } = source
  const layout = presentation.actions.find(
    (a) => a.motion?.program?.type === 'typewriter-layout-v1',
  ).id
  rig.apply({ [layout]: 1 })
  root.updateMatrixWorld(true)
  const choices = new Map()
  const point = new Vector3(),
    u = new Vector3(),
    v = new Vector3()
  for (const part of parts) {
    const node = nodes.get(part.node)
    const destination =
      rig.anchors.get(part.node) ?? new Vector3().fromArray(part.anchor ?? [0, 0, 0])
    const target = destination.clone().applyMatrix4(node.matrixWorld)
    const size = new Box3().setFromObject(node, true).getSize(new Vector3()).length()
    const candidates = []
    // Area-weighted candidates in the upper hemisphere, favouring faces
    // near the intended inspection position instead of the outer edges.
    for (const m of node.children) {
      const {
        index,
        attributes: { position: xyz },
      } = m.geometry
      const vertex = (out, k) =>
        out.fromBufferAttribute(xyz, index ? index.getX(k) : k).applyMatrix4(m.matrixWorld)
      for (let k = 0; k < (index?.count ?? xyz.count); k += 3) {
        vertex(point, k)
        vertex(u, k + 1).sub(point)
        vertex(v, k + 2).sub(point)
        const area = u.z * v.x - u.x * v.z
        if (area <= 1e-12) continue
        point.addScaledVector(u, 1 / 3).addScaledVector(v, 1 / 3)
        const score =
          Math.sqrt(area) / (1 + (100 * point.distanceToSquared(target)) / (size * size))
        candidates.push({ x: point.x, z: point.z, score })
      }
    }
    candidates.sort((a, b) => b.score - a.score)
    choices.set(part.node, candidates)
  }
  const results = new Map()
  const instances = instanceTypewriter(root, parts, nodes)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const inverse = new Matrix4()
  try {
    instances.update()
    for (const part of parts) {
      const node = nodes.get(part.node)
      const options = choices.get(part.node)
      const hs = presentation.hotspots
      const hit = options.find(({ x, z }) => {
        ray.ray.origin.set(x, 30, z)
        return instances.pickHotspot(ray, hs)?.node === part.node
      })
      assert.ok(hit, part.node + ' blocked, candidates ' + options.length)
      instances.select(part.node)
      const entries = instances.highlightEntries()
      assert.ok(entries.length, part.node)
      // Resolve the first face at these screen coordinates, including an
      // overlying face of the same part. Reuse the geometry only.
      let highest = -Infinity
      for (const entry of entries) {
        const {
          index,
          attributes: { position: xyz },
        } = entry.geometry
        const vertex = (out, k) =>
          out.fromBufferAttribute(xyz, index ? index.getX(k) : k).applyMatrix4(entry.matrixWorld)
        const p = new Vector3()
        for (let k = 0; k < (index?.count ?? xyz.count); k += 3) {
          const got = ray.ray.intersectTriangle(
            vertex(point, k),
            vertex(u, k + 1),
            vertex(v, k + 2),
            true,
            p,
          )
          if (got) highest = Math.max(highest, got.y)
        }
      }
      assert.ok(Number.isFinite(highest), part.node)
      const anchor = point
        .set(hit.x, highest, hit.z)
        .applyMatrix4(inverse.copy(node.matrixWorld).invert())
      const local = anchor.toArray().map((n) => Number(n.toFixed(8)))
      const world = point.fromArray(local).applyMatrix4(node.matrixWorld)
      ray.ray.origin.set(world.x, 30, world.z)
      assert.equal(instances.pickHotspot(ray, hs)?.node, part.node, part.node)
      results.set(part.node, local)
    }
    assert.equal(results.size, 572)
    return results
  } finally {
    instances.dispose()
    rig.apply({})
  }
}
