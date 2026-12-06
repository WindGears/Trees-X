import { Vector3, type Box3, type Ray } from 'three'
import type { Hotspot } from './types'

export interface BoxPickEntry {
  box: Box3
  hotspot: Hotspot
}

export interface HoverPickOptions {
  domElement: HTMLElement
  canPick: () => boolean
  pick: (clientX: number, clientY: number) => Hotspot | undefined
  throttleMs?: number
}

const scratchHit = new Vector3()

/** Tests a ray against optional coarse bounds and returns the closest hit hotspot. */
export function pickByBoxes(
  ray: Ray,
  entries: readonly BoxPickEntry[],
  coarseBox?: Box3,
): Hotspot | undefined {
  if (coarseBox && (coarseBox.isEmpty() || !ray.intersectsBox(coarseBox))) return undefined
  let bestDistanceSq = Infinity
  let bestHotspot: Hotspot | undefined
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!
    if (entry.box.isEmpty()) continue
    if (!ray.intersectBox(entry.box, scratchHit)) continue
    const distanceSq = ray.origin.distanceToSquared(scratchHit)
    if (distanceSq < bestDistanceSq) {
      bestDistanceSq = distanceSq
      bestHotspot = entry.hotspot
    }
  }
  return bestHotspot
}

/** Manages throttled hover picking, pointer cursor state, and a floating DOM tooltip pill. */
export function createHoverPicker(options: HoverPickOptions) {
  const { domElement, canPick, pick, throttleMs = 70 } = options
  const doc = domElement.ownerDocument

  const tip = doc.createElement('div')
  tip.className = 'wb-hover-tip'
  tip.setAttribute('aria-hidden', 'true')
  Object.assign(tip.style, {
    position: 'fixed',
    left: '0px',
    top: '0px',
    zIndex: '30',
    pointerEvents: 'none',
    display: 'none',
    alignItems: 'center',
    gap: '7px',
    padding: '5px 10px',
    borderRadius: '999px',
    background: 'rgba(18, 22, 28, 0.88)',
    color: '#f4f2ec',
    fontSize: '12px',
    fontWeight: '500',
    lineHeight: '1.2',
    letterSpacing: '0.01em',
    whiteSpace: 'nowrap',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.28)',
    backdropFilter: 'blur(8px)',
  })

  const dot = doc.createElement('span')
  Object.assign(dot.style, {
    width: '6px',
    height: '6px',
    borderRadius: '999px',
    background: '#d9be83',
    flex: '0 0 auto',
  })

  const label = doc.createElement('span')
  tip.append(dot, label)
  domElement.parentElement?.append(tip)

  let disposed = false
  let lastRun = -Infinity
  let timer: ReturnType<typeof setTimeout> | undefined
  let pendingX = 0
  let pendingY = 0
  let hasPending = false

  function hideTip() {
    if (tip.style.display !== 'none') tip.style.display = 'none'
    if (label.textContent) label.textContent = ''
    if (domElement.style.cursor) domElement.style.cursor = ''
  }

  function clear() {
    hasPending = false
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    hideTip()
  }

  function evaluate(clientX: number, clientY: number) {
    hasPending = false
    lastRun = performance.now()
    if (disposed || !canPick()) {
      clear()
      return
    }
    const hit = pick(clientX, clientY)
    if (!hit) {
      hideTip()
      return
    }
    if (!tip.parentElement && domElement.parentElement) domElement.parentElement.append(tip)
    label.textContent = hit.name
    const maxLeft =
      typeof window !== 'undefined' && window.innerWidth > 180
        ? window.innerWidth - 180
        : clientX + 14
    const left = Math.max(8, Math.min(maxLeft, Math.round(clientX + 14)))
    const top = Math.max(8, Math.round(clientY - 12))
    tip.style.left = `${left}px`
    tip.style.top = `${top}px`
    tip.style.display = 'inline-flex'
    domElement.style.cursor = 'pointer'
  }

  function onPointerMove(event: PointerEvent) {
    if (disposed || event.pointerType === 'touch' || event.buttons !== 0 || !canPick()) {
      clear()
      return
    }
    pendingX = event.clientX
    pendingY = event.clientY
    hasPending = true
    const elapsed = performance.now() - lastRun
    if (elapsed >= throttleMs) {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      evaluate(pendingX, pendingY)
      return
    }
    if (timer === undefined) {
      timer = setTimeout(() => {
        timer = undefined
        if (hasPending && !disposed) evaluate(pendingX, pendingY)
      }, throttleMs - elapsed)
    }
  }

  function onPointerLeave() {
    clear()
  }

  domElement.addEventListener('pointermove', onPointerMove)
  domElement.addEventListener('pointerleave', onPointerLeave)

  return {
    tip,
    clear,
    dispose() {
      if (disposed) return
      disposed = true
      clear()
      domElement.removeEventListener('pointermove', onPointerMove)
      domElement.removeEventListener('pointerleave', onPointerLeave)
      tip.remove()
    },
  }
}
