import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { applyTypewriterShell, isShellSurface, shapedSurfaces } from './typewriterShell'

async function shellFixture(version: string) {
  const data = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .read('public/models/bundles/kimi-typewriter/' + version + '/model.glb')
  const root = new Group()
  const entries = []
  for (const node of data.getRoot().listNodes()) {
    const name = node.getName()
    if (!isShellSurface(name)) continue
    const primitive = node.getMesh()!.listPrimitives()[0]!
    const geometry = new BufferGeometry()
    const indices = primitive.getIndices()!.getArray()!
    geometry.setIndex(new BufferAttribute(indices, 1))
    for (const attr of primitive.listSemantics()) {
      const a = primitive.getAttribute(attr)!
      geometry.setAttribute(
        attr.toLowerCase(),
        new BufferAttribute(a.getArray()!, a.getElementSize()),
      )
    }
    const material = new MeshStandardMaterial()
    material.name = primitive.getMaterial()!.getName()
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    root.add(mesh)
    entries.push({ mesh, geometry, material })
  }
  return { root, entries }
}

describe('typewriter display shell', () => {
  it.each(['v1', 'v2', 'paint-study'])(
    'keeps %s topology, material, UV seams, handedness and source lifetime',
    async (version) => {
      const { root, entries } = await shellFixture(version)
      const edition = applyTypewriterShell(root)
      let disposed = 0,
        originalDisposals = 0
      try {
        expect(entries.length).toBe(Object.keys(shapedSurfaces).length)
        const t = new Vector3(),
          n = new Vector3()
        for (const { mesh, geometry, material } of entries) {
          const formed = mesh.geometry
          formed.addEventListener('dispose', () => disposed++)
          geometry.addEventListener('dispose', () => originalDisposals++)
          material.addEventListener('dispose', () => originalDisposals++)
          expect(mesh.material).toBe(material)
          expect(formed).not.toBe(geometry)
          expect(formed.index!.array).toEqual(geometry.index!.array)
          for (const [key, attr] of Object.entries(geometry.attributes)) {
            if (!['normal', 'position', 'tangent'].includes(key))
              expect(formed.getAttribute(key).array).toEqual(attr.array)
          }
          const position = formed.getAttribute('position'),
            normal = formed.getAttribute('normal'),
            tangent = formed.getAttribute('tangent')
          let error = 0,
            moved = 0
          for (let i = 0; i < position.count; i++) {
            moved += +!n
              .fromBufferAttribute(position, i)
              .equals(t.fromBufferAttribute(geometry.getAttribute('position'), i))
            n.fromBufferAttribute(normal, i)
            error = Math.max(error, Math.abs(n.length() - 1))
            if (tangent) {
              t.fromBufferAttribute(tangent, i)
              error = Math.max(
                error,
                Math.abs(n.dot(t)),
                Math.abs(t.length() - 1),
                Math.abs(tangent.getW(i) - geometry.getAttribute('tangent').getW(i)),
              )
            }
          }
          expect(moved).toBeGreaterThan(0)
          expect(error).toBeLessThan(0.002)
        }
      } finally {
        edition.dispose()
        edition.dispose()
        expect(disposed).toBe(entries.length)
        expect(originalDisposals).toBe(0)
        for (const { mesh, geometry, material } of entries) {
          expect(mesh.geometry).toBe(geometry)
          geometry.dispose()
          material.dispose()
        }
      }
    },
    20000,
  )
  it('rejects a duplicate or missing surface and unwinds partial replacements', async () => {
    const { root, entries } = await shellFixture('v1')
    const first = entries[0]!.mesh
    root.remove(first)
    expect(() => applyTypewriterShell(root)).toThrow(/缺少/)
    root.add(entries[1]!.mesh.clone())
    expect(() => applyTypewriterShell(root)).toThrow(/重复/)
    for (const { mesh, geometry, material } of entries) {
      expect(mesh.geometry).toBe(geometry)
      geometry.dispose()
      material.dispose()
    }
  })
})
