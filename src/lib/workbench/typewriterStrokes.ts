import { Quaternion, Vector3, type Object3D } from 'three'
import { isVerifiedTypewriterBundle } from './typewriterCandidate'
import type { TypewriterPart } from './typewriterRig'
import type { ProductPresentation } from './types'
import measured from './typewriterStrokes.json'

interface StrikeJoint {
  index: number
  axis: Vector3
  pivot: Vector3
  home: number
  layered: number
}

// A binding belongs to a particular model. Unrelated administrator bundles
// keep their declared stroke indices and their own local node origins.
export function bindStrokeJoints(
  parts: readonly TypewriterPart[],
  source: ProductPresentation['source'],
) {
  const joints = new Map<number, StrikeJoint>()
  if (source.kind !== 'glb' || !isVerifiedTypewriterBundle(source)) return joints
  const byId = new Map(parts.map((p) => [p.id, p]))
  for (const row of measured) {
    const key = byId.get(row.key)
    if (key?.group !== 'keys' || key.index !== row.index) throw Error('打字机校准键位不匹配')
    for (const [group, data] of [
      ['typebars', row.bar],
      ['levers', row.lever],
    ] as const) {
      const part = byId.get(data.id)
      if (
        part?.group !== group ||
        joints.has(part.id) ||
        (part.index !== row.index && !(group === 'levers' && part.index === -1))
      )
        throw Error('打字机校准节点不匹配')
      const axis = new Vector3(1, 0, 0)
      if (group === 'levers')
        axis.applyQuaternion(new Quaternion(...part.quaternion).normalize().invert()).normalize()
      joints.set(part.id, {
        index: row.index,
        pivot: new Vector3().fromArray(data.pivot),
        axis,
        home: data.radians,
        layered: data.layered,
      })
    }
  }
  return joints
}

export function createJointMotion() {
  const delta = new Quaternion(),
    offset = new Vector3()
  return (node: Object3D, joint: StrikeJoint, hit: number, layer: number) => {
    // Rotate about the measured point, preserving its parent-space position.
    // The caller first reconstructs the absolute layout pose on every seek.
    if (!hit) return
    const angle = hit * (joint.home + (joint.layered - joint.home) * layer)
    delta.setFromAxisAngle(joint.axis, angle)
    offset.copy(joint.pivot).applyQuaternion(delta).negate().add(joint.pivot)
    node.position.add(offset.applyQuaternion(node.quaternion))
    node.quaternion.multiply(delta)
  }
}
