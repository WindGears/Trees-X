import { Vector3 } from 'three'
import { computeSphericalArc, sampleSphericalArc, type SphericalArc } from './cameraMotion'
import type { ProductPresentation } from './types'

/** Match the structure's footprint while preserving the visitor's orbit and
 * relative zoom. A look at another view or a panned camera opts out. */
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
    advance(
      next: number,
      eye: Vector3,
      center: Vector3,
      available: boolean,
      returning?: SphericalArc,
    ) {
      if (last === next) return false
      sampleSphericalArc(arc, last, previousPosition, previousTarget)
      last = next
      if (returning) {
        // A return to the overview may finish before or after the moving parts.
        // Change its destination without restarting the camera's GSAP tween.
        sampleSphericalArc(arc, next, previousPosition, previousTarget)
        previousTarget.toArray(returning.toTarget)
        returning.toRadius = arc.fromRadius + (arc.toRadius - arc.fromRadius) * next
        returning.toPhi = arc.fromPhi + (arc.toPhi - arc.fromPhi) * next
        const theta = arc.fromTheta + arc.deltaTheta * next - returning.fromTheta
        returning.deltaTheta = Math.atan2(Math.sin(theta), Math.cos(theta))
        return false
      }
      if (!available || center.distanceToSquared(previousTarget) > 1e-10) return false
      if (eye.distanceToSquared(previousPosition) < 1e-10) {
        sampleSphericalArc(arc, next, eye, center)
      } else {
        const radius = previousPosition.distanceTo(previousTarget)
        eye.sub(center)
        sampleSphericalArc(arc, next, previousPosition, center)
        eye.multiplyScalar(previousPosition.distanceTo(center) / radius).add(center)
      }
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
