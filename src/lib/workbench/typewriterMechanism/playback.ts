import { gsap } from 'gsap'
import { lineChannel, returnChannel } from './channels'
import type { SceneAdapter } from '../adapter'

// A single type guide admits one character at a time. Keyboard, repeat and
// the A-key button share this queue. No timers or independent render loop.
export function createKeyPlayback(changed: () => void, reduced: () => boolean) {
  const pending: string[] = []
  let stroke: gsap.core.Tween | undefined, feed: gsap.core.Tween | undefined
  function run(adapter: SceneAdapter, command: string) {
    const pose = adapter.pose
    const render = () => {
      adapter.apply()
      changed()
    }
    function advance() {
      const move = adapter.escapement?.(pose, command)
      if (!move) return
      const { channel, to, line, teeth, ribbonSteps } = move
      feed?.kill()
      const finish = () => {
        feed = undefined
        pose[channel] = to
        if (line !== undefined) pose[lineChannel] = line
        if (teeth !== undefined) pose.__strike_teeth = teeth
        if (ribbonSteps !== undefined) pose.__strike_ribbon = ribbonSteps
        render()
      }
      feed = gsap.to(pose, {
        paused: true,
        [channel]: to,
        ...(teeth === undefined ? {} : { __strike_teeth: teeth }),
        ...(ribbonSteps === undefined ? {} : { __strike_ribbon: ribbonSteps }),
        ...(line === undefined ? {} : { [lineChannel]: line }),
        duration: line === undefined ? 0.066 : 0.127,
        ease: 'power2.out',
        onUpdate: render,
        onComplete: finish,
        onInterrupt: finish,
      })
      feed.play()
    }
    pose[command] = 0
    const release = () => {
      stroke = undefined
      pose[command] = 0
      render()
    }
    stroke = gsap.to(pose, {
      paused: true,
      [command]: 1,
      duration: pending.length ? 0.085 : 0.126,
      repeat: 1,
      yoyo: true,
      ease: 'power1.inOut',
      onUpdate: render,
      onInterrupt: release,
      onRepeat: () => {
        if (command === returnChannel && !reduced()) advance()
      },
      onComplete: () => {
        release()
        if (reduced()) {
          pending.length = 0
          return
        }
        if (command !== returnChannel) advance()
        const next = pending.shift()
        if (next) run(adapter, next)
      },
    })
    stroke.play()
  }
  return {
    enqueue(adapter: SceneAdapter, command: string) {
      if (reduced()) return
      if (!stroke) run(adapter, command)
      // Holding a repeating key must not leave a long tail after release.
      else if (pending.length < 6 && (pending.length < 2 || pending.at(-1) !== command))
        pending.push(command)
    },
    clear() {
      pending.length = 0
      stroke?.kill()
      feed?.kill()
      stroke = feed = undefined
    },
  }
}
