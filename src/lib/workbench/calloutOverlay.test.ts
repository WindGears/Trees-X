// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { createCalloutOverlay } from './calloutOverlay'

vi.mock('gsap', () => ({
  gsap: { ticker: { add: vi.fn(), remove: vi.fn() }, killTweensOf: vi.fn(), to: vi.fn() },
}))

it('keeps measuring floating obstacles while refreshing label sizes only when layout inputs change', async () => {
  type ResizeCallback = (records: { target: Element }[]) => void
  const observed = new Map<Element, ResizeCallback>()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: ResizeCallback) {}
      observe(target: Element) {
        observed.set(target, this.callback)
      }
      unobserve(target: Element) {
        observed.delete(target)
      }
      disconnect() {
        observed.clear()
      }
    },
  )
  const fonts = new EventTarget()
  const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  Object.defineProperty(document, 'fonts', { value: fonts, configurable: true })

  const root = document.createElement('div')
  root.className = 'wb-floating'
  root.innerHTML = `
    <aside class="wb-panel"></aside>
    <div class="wb-hotspots wb-callouts">
      <svg><path data-part="door"/><circle data-part="door"/>
        <path data-part="wheel"/><circle data-part="wheel"/></svg>
      <button data-part="door" hidden>Door</button>
      <button data-part="wheel" hidden>Wheel</button>
    </div>`
  document.body.append(root)
  const host = root.querySelector<HTMLElement>('.wb-callouts')!
  const panel = root.querySelector<HTMLElement>('.wb-panel')!
  const buttons = [...host.querySelectorAll('button')]
  const hostRect = vi
    .spyOn(host, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 0, 960, 640))
  let panelX = 740
  const panelRect = vi
    .spyOn(panel, 'getBoundingClientRect')
    .mockImplementation(() => new DOMRect(panelX, 100, 200, 360))
  const labelSize = vi.fn((size: number) => {
    expect(buttons.every((button) => !button.hidden)).toBe(true)
    return size
  })
  for (const button of buttons) {
    Object.defineProperties(button, {
      offsetWidth: { get: () => labelSize(80) },
      offsetHeight: { get: () => labelSize(32) },
    })
  }

  let selected: string | null = null
  let overlay: ReturnType<typeof createCalloutOverlay> | undefined
  try {
    const callouts = createCalloutOverlay(host, { selected: () => selected, details: () => false })
    overlay = callouts
    expect(labelSize).toHaveBeenCalledTimes(4)
    expect(buttons.every((button) => button.hidden)).toBe(true)

    hostRect.mockClear()
    panelRect.mockClear()
    for (let frame = 0; frame < 5; frame++) {
      panelX -= 6
      callouts.place('door', 270 + frame, 220, true, 0)
      callouts.place('wheel', 500 + frame, 340, true, 0)
      callouts.commit()
    }
    expect(hostRect).toHaveBeenCalledTimes(5)
    expect(panelRect.mock.results.map(({ value }) => value.x)).toEqual([734, 728, 722, 716, 710])
    expect(labelSize).toHaveBeenCalledTimes(4)
    expect(buttons.every((button) => button.hidden)).toBe(true)

    observed.get(panel)?.([{ target: panel }])
    expect(panelRect).toHaveBeenCalledTimes(6)
    expect(labelSize).toHaveBeenCalledTimes(4)

    for (const invalidate of [
      () => callouts.refresh(),
      () => {
        selected = 'door'
        buttons[0]!.setAttribute('aria-pressed', 'true')
        callouts.contextChanged()
      },
      () => observed.get(host)?.([{ target: host }]),
      () => window.dispatchEvent(new Event('resize')),
      () => fonts.dispatchEvent(new Event('loadingdone')),
      () => fonts.dispatchEvent(new Event('loadingerror')),
    ]) {
      labelSize.mockClear()
      invalidate()
      expect(labelSize).toHaveBeenCalledTimes(4)
      expect(buttons[1]!.hidden).toBe(true)
    }

    labelSize.mockClear()
    buttons[1]!.firstChild!.textContent = 'Rear wheel'
    await vi.waitFor(() => expect(labelSize).toHaveBeenCalledTimes(4))
    expect(buttons[1]!.hidden).toBe(true)

    callouts.dispose()
    overlay = undefined
    expect(observed.size).toBe(0)
    labelSize.mockClear()
    window.dispatchEvent(new Event('resize'))
    fonts.dispatchEvent(new Event('loadingdone'))
    fonts.dispatchEvent(new Event('loadingerror'))
    expect(labelSize).not.toHaveBeenCalled()
  } finally {
    overlay?.dispose()
    root.remove()
    vi.unstubAllGlobals()
    if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
    else Reflect.deleteProperty(document, 'fonts')
  }
})

it('avoids museum HUD obstacles, re-measures them on commit, and avoids drag-blink flicker on label crossings', () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  const root = document.createElement('main')
  root.className = 'museum'
  root.innerHTML = `
    <header class="museum-header"></header>
    <div class="museum-identity"></div>
    <div class="museum-control-panel"></div>
    <aside class="museum-inspector"></aside>
    <div class="wb-hotspots wb-callouts">
      <svg>
        <path data-part="a"/><circle data-part="a"/>
        <path data-part="b"/><circle data-part="b"/>
      </svg>
      <button data-part="a" hidden>Part A</button>
      <button data-part="b" hidden>Part B</button>
    </div>`
  document.body.append(root)
  const host = root.querySelector<HTMLElement>('.wb-callouts')!
  const header = root.querySelector<HTMLElement>('.museum-header')!
  const identity = root.querySelector<HTMLElement>('.museum-identity')!
  const dock = root.querySelector<HTMLElement>('.museum-control-panel')!
  const inspector = root.querySelector<HTMLElement>('.museum-inspector')!
  const buttons = [...host.querySelectorAll('button')]
  vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 700))
  vi.spyOn(header, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 64))
  let identityHeight = 140
  const identityRect = vi
    .spyOn(identity, 'getBoundingClientRect')
    .mockImplementation(() => new DOMRect(32, 96, 360, identityHeight))
  vi.spyOn(dock, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 580, 400, 92))
  let inspectorX = 672
  const inspectorRect = vi
    .spyOn(inspector, 'getBoundingClientRect')
    .mockImplementation(() => new DOMRect(inspectorX, 96, 304, 400))
  for (const button of buttons) {
    Object.defineProperties(button, {
      offsetWidth: { get: () => 84 },
      offsetHeight: { get: () => 32 },
    })
  }

  let overlay: ReturnType<typeof createCalloutOverlay> | undefined
  try {
    const callouts = createCalloutOverlay(host, { selected: () => null, details: () => false })
    overlay = callouts
    identityRect.mockClear()
    inspectorRect.mockClear()

    // Anchors sit near bottom dock and top-left identity; labels must avoid both HUD obstacles.
    callouts.place('a', 200, 180, true, 1)
    callouts.place('b', 450, 560, true, 1)
    callouts.commit()

    expect(identityRect).toHaveBeenCalledTimes(1)
    expect(inspectorRect).toHaveBeenCalledTimes(1)
    const parsePos = (btn: HTMLButtonElement) => {
      const m = btn.style.transform.match(/translate3d\(([-\d.]+)px,([-\d.]+)px,0\)/)
      expect(m).not.toBeNull()
      return { x: Number(m![1]), y: Number(m![2]), w: 84, h: 32 }
    }
    const posB = parsePos(buttons[1]!)
    const overlapsDock =
      posB.x < 700 + 6 && posB.x + posB.w + 6 > 300 && posB.y < 672 + 6 && posB.y + posB.h + 6 > 580
    expect(overlapsDock).toBe(false)

    // Collapse identity and slide inspector; commit re-measures both.
    identityHeight = 28
    inspectorX = 700
    // Cross labels a & b smoothly in mid-viewport without hitting any fixed obstacle -> should not fade out.
    buttons.forEach((btn) => {
      btn.dataset.layoutVisible = 'true'
    })
    callouts.place('a', 420, 320, true, 1)
    callouts.place('b', 420, 360, true, 1)
    callouts.commit()
    expect(identityRect).toHaveBeenCalledTimes(2)
    expect(inspectorRect).toHaveBeenCalledTimes(2)

    callouts.place('a', 420, 360, true, 1)
    callouts.place('b', 420, 320, true, 1)
    callouts.commit()
    expect(buttons[0]!.dataset.layoutVisible).toBe('true')
    expect(buttons[1]!.dataset.layoutVisible).toBe('true')
  } finally {
    overlay?.dispose()
    root.remove()
    vi.unstubAllGlobals()
  }
})
