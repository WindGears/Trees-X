import { Quaternion, Vector3, type Object3D } from 'three'
import { list, number, object, string, vector } from './validation'
import { bindStrokeJoints, createJointMotion } from './typewriterStrokes'
import { computeTypewriterDisassemblyLayout } from './typewriterDisassemblyLayout'
import type { ProductPresentation, Vec3 } from './types'

type Rotation = [number, number, number, number]
export interface TypewriterPart {
  node: string
  name?: string
  family?: string
  id: number
  group: string
  index: number
  phase: [number, number]
  anchor?: Vec3
  position: Vec3
  exploded: Vec3
  flat: Vec3
  quaternion: Rotation
  explodedQuaternion: Rotation
  flatQuaternion: Rotation
}
const groups = ['keys', 'levers', 'typebars', 'ribbon', 'carriage', 'frame', 'hardware', 'shell']
function rotation(value: unknown): Rotation {
  if (!Array.isArray(value) || value.length !== 4) throw new Error('部件旋转数据无效')
  const result = value.map(number) as Rotation
  if (Math.abs(Math.hypot(...result) - 1) > 0.001) throw new Error('部件旋转须使用单位四元数')
  return result
}
export function parseTypewriterRig(value: unknown): TypewriterPart[] {
  const data = object(value)
  if (data.version !== 1 || data.type !== 'typewriter-layout-v1')
    throw new Error('打字机动作数据版本无效')
  const parts = list(data.parts, (value): TypewriterPart => {
    const p = object(value)
    if (!Array.isArray(p.phase) || p.phase.length !== 2) throw new Error('部件分层区间无效')
    const phase: [number, number] = [number(p.phase[0]), number(p.phase[1])]
    const id = number(p.id),
      index = number(p.index),
      group = string(p.group)
    if (
      !Number.isInteger(id) ||
      id < 0 ||
      !Number.isInteger(index) ||
      index < -1 ||
      phase[0] < 0 ||
      phase[1] > 1 ||
      phase[0] >= phase[1] ||
      !groups.includes(group)
    )
      throw new Error('部件分组或分层区间无效')
    return {
      node: string(p.node),
      name: typeof p.name === 'string' ? p.name : undefined,
      family: typeof p.family === 'string' ? p.family : undefined,
      id,
      index,
      group,
      phase,
      anchor: p.anchor === undefined ? undefined : vector(p.anchor),
      position: vector(p.position),
      exploded: vector(p.exploded),
      flat: vector(p.flat),
      quaternion: rotation(p.quaternion),
      explodedQuaternion: rotation(p.explodedQuaternion),
      flatQuaternion: rotation(p.flatQuaternion),
    }
  })
  if (
    !parts.length ||
    parts.length > 4096 ||
    new Set(parts.map((p) => p.node)).size !== parts.length ||
    new Set(parts.map((p) => p.id)).size !== parts.length
  )
    throw new Error('打字机部件数据为空或重复')
  return parts
}
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const ease = (v: number) => {
  const x = clamp(v)
  return x * x * (3 - 2 * x)
}
const segment = (a: number, b: number, v: number) => ease((v - a) / (b - a))
// Structure disassembly uses a deterministic two-phase mechanical layout:
// Phase 1 (0 -> 0.6) unpacks vertically into non-overlapping concentric tiers;
// Phase 2 (0.6 -> 1) routes groups along collision-free altitude waves into a
// non-overlapping flat Knoll display inside the pedestal slab. Every rest pose
// (value = 0) stays bit-identical to rig.json.
// Known packages use the guide and linkage measurements. The extracted
// rig alone mislabels three character slots as screws or small hardware.
// Every update starts from rest; camera and rendering stay outside the controller.
export function bindTypewriterRig(
  parts: TypewriterPart[],
  nodes: Map<string, Object3D>,
  p: ProductPresentation,
) {
  const action = p.actions.find((a) => a.motion?.program?.type === 'typewriter-layout-v1')
  if (!action) throw new Error('打字机缺少结构展示动作')
  const joints = bindStrokeJoints(parts, p.source)
  const strokeIndex = (part: TypewriterPart) => joints.get(part.id)?.index ?? part.index
  const turn = createJointMotion()
  const strikes = p.actions.flatMap((a) =>
    a.behavior?.type === 'typewriter-strike'
      ? [{ id: a.id, index: a.behavior.index, node: a.node }]
      : [],
  )
  for (const strike of strikes) {
    if (
      !parts.some(
        (part) => part.node === strike.node && part.group === 'keys' && part.index === strike.index,
      ) ||
      !['typebars', 'levers'].every((group) =>
        parts.some((part) => part.group === group && strokeIndex(part) === strike.index),
      )
    )
      throw new Error('击发动作缺少对应的按键、键杠杆或字杆')
  }
  const plans = computeTypewriterDisassemblyLayout(parts)
  const bindings = parts.map((part, i) => {
    const node = nodes.get(part.node)
    if (!node || node.userData.partId !== part.id)
      throw new Error('模型与部件动作清单不一致：' + part.node)
    const plan = plans[i]!
    const index = strokeIndex(part)
    return {
      part,
      node,
      joint: joints.get(part.id),
      channel: index < 0 ? undefined : `__strike_idx_${index}`,
      actions: strikes.filter((strike) => strike.index === index),
      position: plan.position,
      exploded: plan.exploded,
      flat: plan.flat,
      quaternion: plan.quaternion,
      explodedQuaternion: plan.explodedQuaternion,
      flatQuaternion: plan.flatQuaternion,
      phase: plan.phase,
      flatWindow: plan.flatWindow,
      transitY: plan.transitY,
    }
  })
  const axis = new Vector3(1, 0, 0),
    delta = new Quaternion()
  return (pose: Record<string, number>) => {
    const value = clamp(pose[action.id] ?? 0),
      progress = clamp(value / 0.6),
      flat = segment(0.6, 1, value),
      // Widen only as the rows separate. Settle all moving links before
      // the first flat-layout transfer to avoid dipping through the tray.
      layer = segment(0.38, 0.6, value),
      travel = joints.size ? 1 - segment(0.6, 0.67, value) : 1,
      packingProgress = clamp((value - 0.6) / 0.4)
    for (const b of bindings) {
      const { part, node } = b
      if (value <= 0.6) {
        const f = segment(b.phase[0], b.phase[1], progress)
        node.position.copy(b.position).lerp(b.exploded, f)
        node.quaternion.copy(b.quaternion).slerp(b.explodedQuaternion, f)
      } else {
        const t = segment(b.flatWindow[0], b.flatWindow[1], packingProgress),
          ascend = segment(0, 0.25, t),
          glide = segment(0.25, 0.7, t),
          descend = segment(0.7, 1, t)
        node.position.set(
          b.exploded.x + (b.flat.x - b.exploded.x) * glide,
          t < 0.25
            ? b.exploded.y + (b.transitY - b.exploded.y) * ascend
            : b.transitY + (b.flat.y - b.transitY) * descend,
          b.exploded.z + (b.flat.z - b.exploded.z) * glide,
        )
        node.quaternion.copy(b.explodedQuaternion).slerp(b.flatQuaternion, glide)
      }
      let hit = b.channel ? clamp(pose[b.channel] ?? 0) : 0
      for (const strike of b.actions) hit = Math.max(hit, clamp(pose[strike.id] ?? 0))
      if (part.group === 'keys') hit = Math.max(hit, clamp(pose[`__strike_node_${part.node}`] ?? 0))
      if (!hit) continue
      if (b.joint) turn(node, b.joint, hit * travel, layer)
      else if (part.group === 'keys') node.position.y -= hit * 0.18 * travel
      else if (part.group === 'levers')
        node.quaternion.multiply(delta.setFromAxisAngle(axis, 0.08 * hit))
      else if (part.group === 'typebars')
        node.quaternion.multiply(delta.setFromAxisAngle(axis, -0.35 * hit * (1 - flat)))
    }
  }
}
