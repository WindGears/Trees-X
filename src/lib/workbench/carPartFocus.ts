import { Box3, Matrix4, Vector3, type PerspectiveCamera } from 'three'
import type { SceneAdapter } from './adapter'
import type { SphericalArc } from './cameraMotion'
import type { Hotspot } from './types'

/** A selected assembly can grow, translate and rotate while the user orbits.
 * Sample its live bounds from the same pose as the mesh. Never own a clock. */
export function followCarPart(
  adapter: SceneAdapter,
  camera: PerspectiveCamera,
  hotspot: Hotspot,
  scope?: string,
) {
  const bounds = adapter.selectionBounds
  if (!bounds) return
  const box = new Box3()
  const axis = new Vector3()
  const requested = axis.fromArray(hotspot.cameraOffset).length()
  const horizontal = new Vector3(),
    up = new Vector3()
  const basis = new Matrix4(),
    frame = new Matrix4()
  function updateFrame() {
    axis.fromArray(hotspot.cameraOffset)
    axis.normalize()
    if (axis.lengthSq() === 0) axis.set(0, 0, 1)
    if (scope && adapter.selectionAxis?.(axis)) {
      // Look across the separated stack, or closer to the face of a single
      // layer. The front tyres are steered in opposite relation to the camera.
      const towardFront = hotspot.node.endsWith('_1') ? 1 : -1
      const side = Math.sign(axis.x)
      // Show the channel between the pads. The smaller rear caliper
      // faces the main one across the disc.
      const angle =
        scope === 'assembly' ? 64 : scope === 'brake' ? 72 : scope === 'auxiliary' ? -59 : 33
      axis.y = 0
      axis.normalize().applyAxisAngle(camera.up, (side * towardFront * angle * Math.PI) / 180)
      axis.y = scope === 'assembly' ? 0.24 : 0.28
      axis.normalize()
    }
    if (scope === 'assembly' && hotspot.node.startsWith('ReventonPart__suspension_')) {
      const side = hotspot.node.endsWith('_left') ? -1 : 1
      if (hotspot.node.includes('_front_')) axis.set(-0.4 * side, 0.64, -1)
      else axis.set(0.3 * side, 1, -0.6)
    }
    if (Math.abs(axis.dot(camera.up)) > 0.999) axis.z += 0.01
    axis.normalize()
    horizontal.crossVectors(camera.up, axis).normalize()
    up.crossVectors(axis, horizontal).normalize()
    basis.makeBasis(horizontal, up, axis)
    frame.copy(basis).transpose()
  }
  const center = new Vector3()
  const previous = new Vector3()
  // Measure each mesh in camera space. A world AABB overestimates the length
  // of a turned wheel and leaves a large empty margin on the opposite side.
  updateFrame()
  const half = new Vector3()
  function sample() {
    box.getCenter(center).applyMatrix4(basis)
    box.getSize(half).multiplyScalar(0.5)
    const v = Math.tan((camera.fov * Math.PI) / 360)
    const fit = Math.max(half.x / (v * camera.aspect * 0.72), half.y / (v * 0.64))
    const radius = Math.max(0.3, half.z + fit)
    return scope ? radius : Math.max(requested, radius * 0.9)
  }
  if (!bounds(box, frame)) return
  let distance = sample()
  return {
    center,
    eye: axis.clone().multiplyScalar(distance).add(center),
    advance(eye: Vector3, target: Vector3, tween?: SphericalArc) {
      // The front wheel returns to centre. Only the measuring frame should
      // follow its axle. Keep the user's current orbit and relative zoom.
      if (scope && adapter.selectionAxis) updateFrame()
      if (!bounds(box, frame)) return false
      previous.copy(center)
      const last = distance
      distance = sample()
      if (center.distanceToSquared(previous) < 1e-14 && Math.abs(distance - last) < 1e-7)
        return false
      if (tween) {
        center.toArray(tween.toTarget)
        tween.toRadius = distance
        return false
      }
      // Preserve the viewer's orientation and relative zoom, including edits
      // made during the focus transition.
      eye.sub(target).multiplyScalar(distance / last)
      target.add(center).sub(previous)
      eye.add(target)
      return true
    },
  }
}
