import { chainStart, chainEnd, pedalStart, pedalPeak, pedalEnd } from '../pianoCandidate'
import { action } from './action'
import { cabinet } from './case'
import { dampers } from './dampers'
import { drive, phase } from './drive'
import { frame, rack, backAction } from './frame'
import { keyset } from './keys'
import { lyre } from './lyre'
import { resonator, plate } from './resonator'
import { stringing } from './stringing'
import type { Kit } from './kit'

export const wingMotion = [465, 466]
export const lidMotion = [434, 435, 462, 533, 534, 584]
export const deskMotion = [431, 432, 433, 673, 675, 678, 679, 680, 683, 709, 710]
export const frontMotion = [425, 428]
export const keyboardMotion = [422, 421, 423, 651]
export const actionMotion = [0, 3, 7, 37, 67, 87, 90, 106, 132, 142]
export const plateMotion = [17, 18, 34, 436]
export const acousticMotion = [102, 103, 105, 157]
export const sustainMotion = [717, 718, 756, 757, 758, 759, 760, 809, 811, 814]

/** Absolute poses. No velocities, clock, history or camera dependencies.
 * The action comes out on the frame before being lifted away from the keys.
 * The string plane returns to its bearings before the sustain demonstration. */
export function sequence(kit: Kit) {
  const { bodies, registration } = kit
  const keys = [...keyboardMotion],
    mechanism = [...actionMotion],
    strings = [...plateMotion]
  const necks: number[] = []
  const rest = drive()(0),
    touch = drive(),
    foot = drive()
  const bank = registration.notes.map((note) => {
    const key = keyset(kit, note),
      move = action(kit, note),
      lift = dampers(kit, note)
    stringing(kit, note)
    necks.push(key.neck)
    const p = note.slot
    keys.push(p.key, p.front, p.check)
    mechanism.push(p.wippen, p.hammer)
    strings.push(p.tuning, p.strings)
    if (p.damper !== undefined) strings.push(p.damper)
    return { pose: key.pose, move, lift }
  })
  frame(kit, necks)
  rack(kit)
  backAction(kit)
  resonator(kit)
  plate(kit)
  const pedal = lyre(kit)
  const wing = cabinet(kit)
  for (const entry of bodies) if (!entry.meshes.length) throw Error('缺少钢琴装配件 ' + entry.name)
  function translate(ids: readonly number[], x: number, y: number, z: number) {
    for (let k = 0; k < ids.length; k++) bodies[ids[k]!]!.root.matrix.makeTranslation(x, y, z)
  }
  function apply(time: number, active = 39) {
    const t = Math.max(0, Math.min(7, time))
    const reveal = phase(t, 0.19, 0.82),
      top = phase(t, 0, 0.45)
    const lids = phase(t, 0.405, 1.32)
    const keyboard = phase(t, 1.475, 2),
      rising = phase(t, 2.12, 2.88)
    const away = phase(t, 3.03, 3.9) * (1 - phase(t, 5.44, pedalStart))
    const aside = phase(t, 4, 4.8) * (1 - phase(t, 5.03, 5.39))
    const board = phase(t, 4.12, 4.92) * (1 - phase(t, 5.02, 5.44))
    const sustain = phase(t, pedalStart, pedalPeak) * (1 - phase(t, 6.02, pedalEnd))
    const clock = (t - chainStart) / (chainEnd - chainStart)
    const stroke = touch(Math.min(1, Math.max(0, clock)))
    const press = foot(0, sustain)
    for (let i = 0; i < bank.length; i++) {
      const b = bank[i]!,
        s = active === i ? stroke : rest
      b.pose(s)
      b.move(s)
      b.lift?.(sustain > 0 ? press : s)
    }
    pedal(sustain)
    translate(lidMotion, 0, 0.95 * top, -2.17 * lids)
    translate(deskMotion, -0.416 * phase(t, 0.68, 1.33), 0.478 * phase(t, 0.07, 0.68), -2.17 * lids)
    translate(wingMotion, 0, 0, 1.25 * reveal)
    for (let i = 0; i < wing.length; i++) wing[i]!.matrix.makeTranslation(0, 0, 1.25 * reveal)
    translate(frontMotion, -0.103 * phase(t, 0.85, 1.12), -0.23 * phase(t, 1.13, 1.44), 0)
    translate(keys, -0.934 * keyboard, 0, 0)
    translate(mechanism, -0.934 * keyboard, 0.51 * rising, 0)
    translate(strings, 0, 0.72 * away, -1.12 * aside)
    translate(acousticMotion, 0, 0.255 * board, 0)
  }
  apply(0)
  return { apply, bank, wing, keys, mechanism, strings, necks }
}
