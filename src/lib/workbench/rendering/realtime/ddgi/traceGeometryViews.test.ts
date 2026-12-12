import { BufferGeometry, Float32BufferAttribute } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createTraceGeometryViews, registerRigidTraceSlice } from './traceGeometryViews'

describe('DDGI rigid index slices', () => {
  it('preserves per-index PBR inputs including coincident vertices with distinct UVs', () => {
    const cache = createTraceGeometryViews()
    const source = new BufferGeometry()
    source.setAttribute(
      'position',
      new Float32BufferAttribute([9, 9, 9, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0], 3),
    )
    source.setAttribute(
      'normal',
      new Float32BufferAttribute([1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0], 3),
    )
    source.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 1], 2))
    source.setIndex([3, 1, 2, 2, 4, 3])
    const release = vi.spyOn(source, 'dispose')
    expect(cache.binding(source, 1)).toBe(source)
    registerRigidTraceSlice(source)
    const view = cache.binding(source, 2)
    const drop = vi.spyOn(view, 'dispose')
    expect(view).not.toBe(source)
    expect(view.getAttribute('position').count).toBe(4)
    for (const name of ['position', 'normal', 'uv']) {
      const attr = source.getAttribute(name)
      const copy = view.getAttribute(name)
      for (let i = 0; i < source.index!.count; i++) {
        for (let c = 0; c < attr.itemSize; c++) {
          expect(copy.getComponent(view.index!.getX(i), c)).toBe(
            attr.getComponent(source.index!.getX(i), c),
          )
        }
      }
    }
    expect(cache.binding(source, 3)).toBe(view)
    cache.prune(3)
    expect(drop).not.toHaveBeenCalled()
    cache.prune(4)
    expect(drop).toHaveBeenCalledOnce()
    const fresh = cache.binding(source, 5)
    const free = vi.spyOn(fresh, 'dispose')
    cache.dispose()
    cache.dispose()
    expect(free).toHaveBeenCalledOnce()
    expect(drop).toHaveBeenCalledOnce()
    expect(release).not.toHaveBeenCalled()
    source.dispose()
  })

  it('borrows dense slices without taking ownership of their buffers', () => {
    const source = registerRigidTraceSlice(new BufferGeometry())
    source.setAttribute('position', new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 0], 3))
    source.setIndex([1, 2, 0])
    const cache = createTraceGeometryViews()
    const release = vi.spyOn(source, 'dispose')
    expect(cache.binding(source, 1)).toBe(source)
    cache.dispose()
    expect(release).not.toHaveBeenCalled()
    source.dispose()
  })
})
