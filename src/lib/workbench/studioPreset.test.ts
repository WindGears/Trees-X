import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseProduct } from './api'
import { hasTypewriterStudio, resolveWorkbenchStage } from './studioPreset'
import { defaultStage } from './presentationV2'

afterEach(() => vi.unstubAllGlobals())

function presentation(file: string) {
  return parseProduct(JSON.parse(readFileSync(file, 'utf8')) as unknown).presentation
}
describe('registered photography studio lighting', () => {
  it('changes only lighting for the real typewriter, leaving motion and authored ground height intact', () => {
    const source = presentation('server/src/main/resources/presentations/typewriter-kimi-v1.json')
    const snapshot = JSON.stringify(source)
    const result = resolveWorkbenchStage(source, true)
    expect(hasTypewriterStudio(source)).toBe(true)
    expect(result.groundY).toBe(source.stage?.groundY)
    expect(result.ambient).toBeLessThan(source.stage!.ambient)
    expect(JSON.stringify(source)).toBe(snapshot)
  })
  it('keeps other products and original previews outside the studio preset', () => {
    const source = presentation(
      'server/src/main/resources/presentations/reventon-workbench-v1.json',
    )
    expect(hasTypewriterStudio(source)).toBe(false)
    expect(resolveWorkbenchStage(source, false)).toBe(source.stage)
    expect(resolveWorkbenchStage(source, false, true)).toBe(source.stage)
    expect(resolveWorkbenchStage(source, true)).toEqual({
      ...source.stage,
      background: '#e7e9e5',
      ground: '#d8dcd5',
    })
    expect(hasTypewriterStudio()).toBe(false)
    expect(resolveWorkbenchStage(undefined, false)).toBe(defaultStage)
  })
  it('removes delta fills only from the realtime typewriter reference without changing source configuration', () => {
    const source = presentation('server/src/main/resources/presentations/typewriter-kimi-v1.json'),
      snapshot = JSON.stringify(source),
      webgl = resolveWorkbenchStage(source, false),
      realtime = resolveWorkbenchStage(source, false, true)
    expect(realtime.environmentIntensity).toBe(0.35)
    expect(realtime.key.intensity).toBe(0)
    expect(realtime.rim.intensity).toBe(0)
    expect(realtime.ambient).toBe(webgl.ambient)
    expect(realtime.key.position).toEqual(webgl.key.position)
    expect(realtime.rim.position).toEqual(webgl.rim.position)
    expect(webgl.key.intensity).toBe(0.75)
    expect(webgl.rim.intensity).toBe(0.35)
    expect(webgl.environmentIntensity).toBe(0.9)
    expect(JSON.stringify(source)).toBe(snapshot)
  })
  it('changes only the visible realtime stage palette while retaining its calibrated lighting', () => {
    const source = presentation('server/src/main/resources/presentations/typewriter-kimi-v1.json'),
      snapshot = JSON.stringify(source)
    vi.stubGlobal('location', new URL('http://localhost/?studioMood=dark'))
    const dark = resolveWorkbenchStage(source, false, true),
      webgl = resolveWorkbenchStage(source, false)
    expect(dark.background).toBe('#241c17')
    expect(dark.ground).toBe('#302923')
    expect(webgl.background).toBe('#e7e9e5')
    expect(webgl.ground).toBe('#d8dcd5')
    vi.stubGlobal('location', new URL('http://localhost/?studioMood=light'))
    const light = resolveWorkbenchStage(source, false, true)
    expect(light.background).not.toBe(dark.background)
    expect(light.ground).not.toBe(dark.ground)
    expect({ ...dark, background: light.background, ground: light.ground }).toEqual(light)
    expect(dark.exposure).toBe(1)
    expect(dark.environmentIntensity).toBe(0.35)
    expect(dark.ambient).toBe(0.16)
    expect(dark.key.intensity).toBe(0)
    expect(dark.rim.intensity).toBe(0)
    expect(JSON.stringify(source)).toBe(snapshot)
  })
  it('configures showcase piano concert spotlight and typewriter bay / light / dark moods', () => {
    const piano = presentation('server/src/main/resources/presentations/piano-kimi-v1.json')
    const pianoStage = resolveWorkbenchStage(piano, true, true, undefined, true)
    expect(pianoStage.background).toBe('#0f1115')
    expect(pianoStage.ambient).toBe(0.24)
    expect(pianoStage.environmentIntensity).toBe(0.92)
    expect(pianoStage.key.intensity).toBe(2.35)
    expect(pianoStage.key.color).toBe('#fff3de')
    expect(pianoStage.rim.intensity).toBe(1.15)
    expect(pianoStage.rim.color).toBe('#e6eeff')

    const typewriter = presentation(
      'server/src/main/resources/presentations/typewriter-kimi-v1.json',
    )
    const bayStage = resolveWorkbenchStage(typewriter, true, true, undefined, true, 'bay')
    expect(bayStage.background).toBe('#15171a')
    expect(bayStage.ambient).toBe(0.28)
    expect(bayStage.environmentIntensity).toBe(0.58)

    const lightStage = resolveWorkbenchStage(typewriter, true, true, undefined, true, 'light')
    expect(lightStage.background).toBe('#e7e9e5')
    expect(lightStage.ground).toBe('#d8dcd5')
    expect(lightStage.ambient).toBe(0.16)
    expect(lightStage.environmentIntensity).toBe(0.35)

    const darkStage = resolveWorkbenchStage(typewriter, true, true, undefined, true, 'dark')
    expect(darkStage.background).toBe('#241c17')
    expect(darkStage.ground).toBe('#302923')
    expect(darkStage.ambient).toBe(0.16)
    expect(darkStage.environmentIntensity).toBe(0.35)
  })
})
