import { Mesh, Quaternion, Vector3, type Object3D } from 'three'
import { assemblyLayers, assemblyWindows } from './reventonLayers'
import { clampProgress } from './motionPose'
import type { MotionTrack } from './types'

function ease(a: number, b: number, p: number) {
  const t = clampProgress((p - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// The corner unit leaves its chassis mounts only after the brake clears.
// The spindle and its fixed bracket stay registered to the suspension.
export const cornerTravel = { range: [0.61, 0.77], front: 0.28, rear: 0.3 } as const

// Retain the editable parent track and account for it once. Restore steering
// before withdrawal. All translations below are measured in the fitted wheel
// frame, not the body frame. The tyre never passes through a rim flange.
export function bindWheelRemoval(wheel: Object3D, track?: MotionTrack) {
  const tire = wheel.children.find(
    (c): c is Mesh => c instanceof Mesh && /__(15411|15491)$/.test(c.name),
  )
  if (!tire) return
  const side = wheel.name.startsWith('Motion__Wheel_1_') ? 1 : -1
  const axle = wheel.name.endsWith('_1') ? 1 : -1
  tire.updateMatrix()
  const axis = new Vector3(side, 0, 0).transformDirection(tire.matrix)
  if (axis.x * side < 0.5) return
  const radial = new Vector3(0, axle === 1 ? -0.106 : 0.17, axle).transformDirection(tire.matrix)
  const aux = new Vector3(0, 0.203, 1).transformDirection(tire.matrix)
  const rest = wheel.position.clone(),
    orientation = wheel.quaternion.clone()
  const upright = new Vector3(0.76 * side, 0.313, -1.646)
  const yaw = axle === 1 ? Math.atan2(side * axis.z, side * axis.x) : 0
  const vertical = new Vector3(0, 1, 0)
  const layout = assemblyLayers(wheel.name).map((layer) => ({
    id: layer.id,
    members: wheel.children
      .filter((m) => layer.matches.test(m.name))
      .map((node) => ({
        node,
        rest: node.position.clone(),
      })),
  }))
  const start = track?.range[0] ?? 0.18,
    end = track?.range[1] ?? 0.4
  const adjustment = new Vector3()
  if (track?.type === 'translate') {
    // Preserve the editor's change from the legacy carrier displacement.
    adjustment.fromArray(track.offset).sub(new Vector3(0.65 * side, 0.04, -0.12 * axle))
    if (adjustment.lengthSq() < 1e-12) adjustment.set(0, 0, 0)
  }
  const delta = new Vector3(),
    pivot = new Vector3(),
    rotation = new Quaternion(),
    extra = new Vector3()
  return {
    apply(p: number) {
      const phase = clampProgress((p - start) / (end - start))
      const straighten = ease(assemblyWindows.wheel[0], 0.14, p)
      const cap = ease(0.14, 0.2, p)
      const unbolt = ease(0.185, 0.26, p)
      const pull = ease(0.37, 1, phase)
      const release = ease(0.41, 0.5, p)
      const withdraw = ease(0.5, 0.59, p)
      const disc = ease(0.52, 0.67, p)
      const corner =
        ease(...cornerTravel.range, p) * (axle === 1 ? cornerTravel.front : cornerTravel.rear)
      rotation.setFromAxisAngle(vertical, yaw * straighten)
      pivot.copy(upright).applyQuaternion(rotation)
      wheel.quaternion.copy(orientation).multiply(rotation)
      wheel.position.copy(rest).add(upright).sub(pivot)
      extra.copy(adjustment).applyQuaternion(rotation.invert())
      for (const layer of layout) {
        delta.set(0, 0, 0)
        switch (layer.id) {
          case 'carrier':
          case 'support':
            delta.set(side * corner, 0, 0).applyQuaternion(rotation)
            break
          case 'brake':
          case 'auxiliary':
            delta.addScaledVector(layer.id === 'brake' ? radial : aux, 0.095 * release)
            delta.addScaledVector(axis, 0.485 * withdraw)
            break
          case 'disc':
            delta.addScaledVector(axis, 0.755 * disc)
            break
          default:
            delta.addScaledVector(axis, 1.19 * pull)
            delta.addScaledVector(extra, pull)
            if (layer.id === 'bolts') delta.addScaledVector(axis, 0.24 * unbolt)
            if (layer.id === 'hub') delta.addScaledVector(axis, 0.42 * cap)
        }
        for (const { node, rest } of layer.members) node.position.copy(rest).add(delta)
      }
    },
    dispose() {
      wheel.position.copy(rest)
      wheel.quaternion.copy(orientation)
      for (const layer of layout) for (const m of layer.members) m.node.position.copy(m.rest)
    },
  }
}
