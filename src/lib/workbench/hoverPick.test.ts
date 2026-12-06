// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Box3, Ray, Vector3 } from 'three'
import { createHoverPicker, pickByBoxes } from './hoverPick'
import type { Hotspot } from './types'

function makeHotspot(id: string, name: string): Hotspot {
  return {
    id,
    node: id,
    name,
    description: name,
    cameraOffset: [1, 1, 1],
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('hoverPick', () => {
  it('picks the nearest intersecting bounding box and respects coarse bounds', () => {
    const ray = new Ray(new Vector3(0, 0, 10), new Vector3(0, 0, -1))
    const near = makeHotspot('near', 'Near Part')
    const far = makeHotspot('far', 'Far Part')
    const entries = [
      { box: new Box3(new Vector3(-1, -1, -5), new Vector3(1, 1, -3)), hotspot: far },
      { box: new Box3(new Vector3(-1, -1, 1), new Vector3(1, 1, 3)), hotspot: near },
      { box: new Box3(), hotspot: makeHotspot('empty', 'Empty') },
    ]
    const coarseHit = new Box3(new Vector3(-2, -2, -6), new Vector3(2, 2, 4))
    expect(pickByBoxes(ray, entries, coarseHit)).toBe(near)

    const coarseMiss = new Box3(new Vector3(10, 10, 10), new Vector3(12, 12, 12))
    expect(pickByBoxes(ray, entries, coarseMiss)).toBeUndefined()

    const missRay = new Ray(new Vector3(5, 5, 10), new Vector3(0, 0, -1))
    expect(pickByBoxes(missRay, entries, coarseHit)).toBeUndefined()
  })

  it('throttles pointermove, skips touch/drag, shows pill on hit and cleans up on leave/dispose', () => {
    vi.useFakeTimers()
    const wrapper = document.createElement('div')
    const canvas = document.createElement('canvas')
    wrapper.append(canvas)
    document.body.append(wrapper)

    const hotspot = makeHotspot('door', '右侧车门')
    let active = true
    let nextHit: Hotspot | undefined = hotspot
    const pick = vi.fn(() => nextHit)

    const picker = createHoverPicker({
      domElement: canvas,
      canPick: () => active,
      pick,
      throttleMs: 70,
    })

    const tip = wrapper.querySelector('.wb-hover-tip') as HTMLElement
    expect(tip).toBeTruthy()
    expect(tip.style.pointerEvents).toBe('none')
    expect(tip.style.display).toBe('none')

    // Touch and dragging are ignored.
    canvas.dispatchEvent(
      new PointerEvent('pointermove', { pointerType: 'touch', clientX: 20, clientY: 20 }),
    )
    canvas.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerType: 'mouse',
        buttons: 1,
        clientX: 20,
        clientY: 20,
      }),
    )
    expect(pick).not.toHaveBeenCalled()

    // First mouse hover fires immediately.
    vi.advanceTimersByTime(100)
    canvas.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerType: 'mouse',
        buttons: 0,
        clientX: 50,
        clientY: 60,
      }),
    )
    expect(pick).toHaveBeenCalledTimes(1)
    expect(tip.style.display).toBe('inline-flex')
    expect(tip.textContent).toBe('右侧车门')
    expect(canvas.style.cursor).toBe('pointer')

    // Subsequent move inside throttle window queues trailing update.
    vi.advanceTimersByTime(20)
    canvas.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerType: 'mouse',
        buttons: 0,
        clientX: 80,
        clientY: 90,
      }),
    )
    expect(pick).toHaveBeenCalledTimes(1)

    nextHit = undefined
    vi.advanceTimersByTime(50)
    expect(pick).toHaveBeenCalledTimes(2)
    expect(tip.style.display).toBe('none')
    expect(canvas.style.cursor).toBe('')

    // Hit again, then pointerleave clears it.
    nextHit = hotspot
    vi.advanceTimersByTime(100)
    canvas.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerType: 'mouse',
        buttons: 0,
        clientX: 40,
        clientY: 40,
      }),
    )
    expect(tip.style.display).toBe('inline-flex')
    canvas.dispatchEvent(new PointerEvent('pointerleave'))
    expect(tip.style.display).toBe('none')
    expect(canvas.style.cursor).toBe('')

    // Inactive gate prevents hover picking.
    active = false
    canvas.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerType: 'mouse',
        buttons: 0,
        clientX: 40,
        clientY: 40,
      }),
    )
    expect(pick).toHaveBeenCalledTimes(3)

    picker.dispose()
    expect(wrapper.querySelector('.wb-hover-tip')).toBeNull()
    wrapper.remove()
  })
})
