import { Box3, RectAreaLight, Vector3, type Camera, type Scene } from 'three'

/** A single photographic fill, kept in the light list so changing sections
 * never recompiles the material graph. Its direct contribution is local to
 * the study, separate from the studio's baked room and probe lighting. */
export function createDetailLight(scene: Scene, camera: Camera, selection: (box: Box3) => boolean) {
  const light = new RectAreaLight(0xf5f8ff, 0, 1, 1)
  light.name = 'Reventon / inspection softbox'
  light.userData.traceExclude = true
  const target = new Vector3()
  const box = new Box3()
  const offset = new Vector3()
  scene.add(light)

  return {
    update(isolated: boolean, split: number) {
      const detail = selection(box)
      if (!detail && split <= 0) {
        light.intensity = 0
        return
      }
      if (detail) box.getCenter(target)
      else target.set(0, 0.8, 0)
      const distance = Math.max(0.25, camera.position.distanceTo(target))
      // Aim from just above and beside the lens. A proportional aperture
      // keeps the tread and fasteners readable at different orbit distances.
      offset.set(-0.46, 0.35, 0).multiplyScalar(distance).applyQuaternion(camera.quaternion)
      light.position.copy(camera.position).add(offset)
      light.width = distance * 0.93
      light.height = distance * 0.66
      light.lookAt(target)
      light.intensity = isolated ? 8 : detail ? 4 : Math.min(1, split * 3) * 1.6
      light.updateMatrixWorld()
    },
    dispose() {
      light.removeFromParent()
      light.dispose()
    },
  }
}
