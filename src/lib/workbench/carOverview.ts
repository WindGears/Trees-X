import { Vector3 } from 'three'
import { computeSphericalArc, sampleSphericalArc } from './cameraMotion'
import type { ProductPresentation } from './types'

/** Only the visitor's untouched overview follows the disassembly slider.
 * A manual camera, guided close-up or restored inspection pose stays put.
 * The motion channel supplies the clock, including reduced-motion jumps.
 */
export function createCarOverview(presentation: ProductPresentation, initial: number) {
  if (presentation.source.kind !== 'glb' || presentation.source.adapter !== 'reventon-v1') return
  const structure = presentation.views.find((view) => view.id === 'car-structure')
  if (!structure) return
  const { position, target } = presentation.camera
  const arc = computeSphericalArc(position, target, structure.position, structure.target)
  const previousPosition = new Vector3()
  const previousTarget = new Vector3()
  let last = initial
  return {
    advance(next: number, eye: Vector3, center: Vector3, available: boolean) {
      if (last === next) return false
      sampleSphericalArc(arc, last, previousPosition, previousTarget)
      last = next
      if (
        !available ||
        eye.distanceToSquared(previousPosition) > 1e-10 ||
        center.distanceToSquared(previousTarget) > 1e-10
      )
        return false
      sampleSphericalArc(arc, next, eye, center)
      return true
    },
    // A return from a part close-up keeps the current pose, including partial separation.
    current() {
      if (!last) return
      sampleSphericalArc(arc, last, previousPosition, previousTarget)
      return { position: previousPosition.toArray(), target: previousTarget.toArray() }
    },
  }
}
