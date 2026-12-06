import { describe, expect, it, vi } from 'vitest'
import { BoxGeometry, Group, Matrix4, Vector3 } from 'three'
import { createHighlightOverlay } from './highlightOverlay'

describe('highlightOverlay', () => {
  it('excludes tracing, renders warm brass overlay, syncs parent transforms, and never disposes borrowed geometry', () => {
    const overlay = createHighlightOverlay()
    expect(overlay.group.userData.traceExclude).toBe(true)
    expect(overlay.group.renderOrder).toBe(10)
    expect(overlay.material.color.getHexString()).toBe('e8c474')
    expect(overlay.material.transparent).toBe(true)
    expect(overlay.material.opacity).toBeCloseTo(0.36, 5)
    expect(overlay.material.depthWrite).toBe(false)
    expect(overlay.material.polygonOffset).toBe(true)
    expect(overlay.material.toneMapped).toBe(false)

    const root = new Group()
    root.position.set(2, 0, -1)
    root.scale.setScalar(0.5)
    root.add(overlay.group)

    const geometryA = new BoxGeometry(1, 1, 1)
    const geometryB = new BoxGeometry(2, 1, 1)
    const geoADisposed = vi.fn()
    const geoBDisposed = vi.fn()
    geometryA.addEventListener('dispose', geoADisposed)
    geometryB.addEventListener('dispose', geoBDisposed)
    const materialDisposed = vi.fn()
    overlay.material.addEventListener('dispose', materialDisposed)

    const worldA = new Matrix4().makeTranslation(4, 3, 2)
    overlay.setMeshes([{ geometry: geometryA, matrixWorld: worldA }])
    expect(overlay.group.children).toHaveLength(1)
    const meshA = overlay.group.children[0]!
    expect(meshA.visible).toBe(true)
    expect(meshA.userData.traceExclude).toBe(true)

    root.updateMatrixWorld(true)
    expect(new Vector3().setFromMatrixPosition(meshA.matrixWorld).toArray()).toEqual([4, 3, 2])

    // Sync follows world matrix updates without reallocating.
    worldA.makeTranslation(-1, 5, 0)
    overlay.sync()
    root.updateMatrixWorld(true)
    expect(new Vector3().setFromMatrixPosition(meshA.matrixWorld).toArray()).toEqual([-1, 5, 0])

    // Switching geometry replaces mesh cleanly for WebGPU RenderObject cache safety.
    const worldB = new Matrix4().makeTranslation(0, 1, 0)
    overlay.setMeshes([{ geometry: geometryB, matrixWorld: worldB }])
    expect(overlay.group.children).toHaveLength(1)

    overlay.clear()
    expect(overlay.group.children[0]!.visible).toBe(false)

    overlay.dispose()
    overlay.dispose()
    expect(overlay.group.parent).toBeNull()
    expect(overlay.group.children).toHaveLength(0)
    expect(materialDisposed).toHaveBeenCalledTimes(1)
    expect(geoADisposed).not.toHaveBeenCalled()
    expect(geoBDisposed).not.toHaveBeenCalled()

    geometryA.dispose()
    geometryB.dispose()
    expect(geoADisposed).toHaveBeenCalledTimes(1)
    expect(geoBDisposed).toHaveBeenCalledTimes(1)
  })
})
