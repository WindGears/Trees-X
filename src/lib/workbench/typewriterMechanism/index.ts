import { MathUtils, Vector3, type Object3D } from 'three'
import type { ProductPresentation } from '../types'
import type { TypewriterPart } from '../typewriterRig'
import { buildAction, driveAction } from './action'
import { buildIndex, pitch } from './escapement'
import { buildRailBed } from './tracks'
import { rest, controlSeats } from './rests'
import { fitPlaten } from './platen'
import { buildBed } from './bed'
import { openBasket, carriage } from './casing'
import { createKit, dimensions } from './kit'
import { layOut } from './layout'
import { buildRibbon } from './ribbon'

import { returnChannel, feedChannel, lineChannel, space } from './channels'
const back = '__strike_node_part-056'
const tab = '__strike_node_part-068'
const spaceFulcrum = new Vector3(0, 0.95, 2.7)
const step = pitch
const limit = 10

// The finite exercise stops at the right margin. Retain an integral target
// even when the next key is released during the previous escapement tween.
export function advanceColumn(from: number, command: string, character: boolean) {
  if (command === returnChannel) return 0
  if (command === back) return Math.max(0, from - 1)
  if (command === tab) return Math.min(limit, 4 * (Math.floor(from / 4) + 1))
  return character || command === space ? Math.min(limit, from + 1) : from
}

export function assembleTypewriter(
  parts: TypewriterPart[],
  nodes: Map<string, Object3D>,
  presentation: ProductPresentation,
) {
  const kit = createKit(parts, nodes)
  try {
    const layout = presentation.actions.find(
      (a) => a.motion?.program?.type === 'typewriter-layout-v1',
    )?.id
    if (!layout) throw Error('缺少打字机装配通道')
    const program = layout
    const chains = buildAction(kit)
    openBasket(kit)
    carriage(kit)
    const roll = fitPlaten(kit)
    const ribbon = buildRibbon(kit)
    const runIndex = buildIndex(kit)
    const rollTrucks = buildRailBed(kit)
    rest(kit)
    const compress = controlSeats(kit)
    const bed = buildBed(kit)
    const routes = layOut(kit, chains, bed)
    const drive = driveAction(chains)
    const commands = presentation.actions.flatMap((a) => {
      if (a.behavior?.type !== 'typewriter-strike') return []
      const index = a.behavior.index
      const chain = chains.find((c) => c.index === index)
      if (!chain || chain.cap.name !== a.node) throw Error('击字动作与键杆不匹配')
      return [{ id: a.id, chain }]
    })
    const controls = kit.ordered
      .filter((p) => p.group === 'keys' && p.index < 0)
      .map((p) => ({ key: kit.objects[p.id]!, channel: '__strike_node_' + p.node }))
    const anchors = new Map<string, Vector3>()
    for (const n of kit.objects) {
      const id = n.userData.partId as number
      if (kit.replacement.has(id)) {
        const center = dimensions(n).getCenter(new Vector3())
        if (id === 94 || id === 514) center.set(0, -1.41, 0)
        if (id < 44) center.set(0, 0, 1.17)
        anchors.set(n.name, center)
      }
    }
    function escapement(pose: Record<string, number>, command: string) {
      if ((pose[program] ?? 0) > 0) return
      const character =
        chains.some((c) => c.channel === command) || commands.some((c) => c.id === command)
      const from = pose.__strike_target ?? 0
      const to = advanceColumn(from, command, character)
      const teeth = (pose.__strike_targetTeeth ?? from) + Math.max(0, to - from)
      const ribbonSteps = (pose.__strike_targetRibbon ?? 0) + (character ? 1 : 0)
      if (to === from && !character && command !== returnChannel) return
      pose.__strike_targetTeeth = teeth
      pose.__strike_targetRibbon = ribbonSteps
      if (command === returnChannel) {
        pose.__strike_target = 0
        return { channel: feedChannel, to, teeth, ribbonSteps, line: (pose[lineChannel] ?? 0) + 1 }
      }
      pose.__strike_target = to
      return { channel: feedChannel, to, teeth, ribbonSteps }
    }
    function apply(pose: Record<string, number>) {
      const t = MathUtils.clamp(pose[program] ?? 0, 0, 1)
      for (const r of routes) r.reset()
      const scale = 1 - MathUtils.smoothstep(t, 0.6, 0.616)
      for (const { id, chain } of commands) chain.hit = Math.max(chain.hit, pose[id] ?? 0)
      const hit = drive(pose, scale)
      for (const c of controls) {
        const amount = scale * MathUtils.clamp(pose[c.channel] ?? 0, 0, 1)
        if (c.channel === space) {
          c.key.rotateX(0.361 * amount)
          c.key.position.sub(spaceFulcrum).applyQuaternion(c.key.quaternion).add(spaceFulcrum)
        } else {
          c.key.position.y -= 0.18 * amount
          compress(c.key.name, amount)
        }
      }
      ribbon(hit)
      const column = MathUtils.clamp(pose[feedChannel] ?? 0, 0, limit)
      const shift = 1 - MathUtils.smoothstep(t, 0, 0.055)
      kit.objects[95]!.position.x -= step * column * shift
      for (let i = 103; i <= 109; i++) kit.objects[i]!.position.x -= step * column * shift
      const spoolAngle = (((pose.__strike_ribbon ?? 0) * 0.054) / 0.65) * shift
      kit.objects[110]!.rotateY(spoolAngle)
      kit.objects[111]!.rotateY(spoolAngle)
      rollTrucks(column * shift)
      runIndex(column * shift, (pose.__strike_teeth ?? column) * shift)
      const lever = kit.objects[109]!
      lever.rotateY(0.26 * (pose[returnChannel] ?? 0) * shift)
      const line = (pose[lineChannel] ?? 0) * shift
      roll((-Math.PI / 9) * line)
      for (let i = 104; i <= 106; i++) kit.objects[i]!.rotateX((-Math.PI / 9) * line)
      for (const r of routes) r.travel(t)
    }
    const references = new Map([...bed.lower, ...bed.upper].map((n) => [n.name, n.scale.x]))
    const edition = {
      version: 'front-strike-2',
      parts: parts.length,
      strokes: chains.length,
      references: [
        { count: bed.lower.length, scale: bed.lowerScale },
        { count: bed.upper.length, scale: bed.upperScale },
      ],
    }
    return { apply, escapement, anchors, chains, edition, references, dispose: kit.dispose }
  } catch (error) {
    kit.dispose()
    throw error
  }
}
