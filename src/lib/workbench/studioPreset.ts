import { defaultStage } from './presentationV2'
import type { ProductPresentation, StageConfig } from './types'
import { realtimeReference } from './rendering/realtime/reference'
import { resolveStudioPalette } from './studio/palette'
import { studioPalettes } from './studio/palette'
import type { ShowcaseStudioMood, StudioMood } from './studio/mood'
import { showcaseBayKind } from './rendering/showcase'

export function hasTypewriterStudio(presentation?: ProductPresentation) {
  return presentation?.source.kind === 'glb' && presentation.source.adapter === 'typewriter-v1'
}

/** The registered studio is an authored lighting setup, separate from the product's motion. */
export function resolveWorkbenchStage(
  presentation: ProductPresentation | undefined,
  gallery: boolean,
  realtime = false,
  mood?: StudioMood,
  showcase = false,
  showcaseMood: ShowcaseStudioMood = 'bay',
): StageConfig {
  const source = presentation?.stage ?? defaultStage
  const bay = showcase ? showcaseBayKind(presentation?.source) : undefined
  if (bay === 'piano')
    return {
      ...source,
      background: '#0f1115',
      ambient: 0.24,
      environmentIntensity: 0.92,
      key: { ...source.key, intensity: 2.35, color: '#fff3de' },
      rim: { ...source.rim, intensity: 1.15, color: '#e6eeff' },
    }
  if (hasTypewriterStudio(presentation)) {
    if (bay === 'typewriter' && showcaseMood !== 'bay') {
      const palette = studioPalettes[showcaseMood]
      return {
        ...source,
        background: palette.background,
        ground: palette.ground,
        ambient: realtimeReference.supplementalLights.ambient,
        environmentIntensity: realtimeReference.environment.intensity,
        exposure: 1,
        key: {
          position: [-2.5, 5, 1.5],
          color: '#fff9ef',
          intensity: realtime ? realtimeReference.supplementalLights.key : 0.75,
        },
        rim: {
          position: [3, 3, -2],
          color: '#eef3ff',
          intensity: realtime ? realtimeReference.supplementalLights.rim : 0.35,
        },
      }
    }
    const palette = realtime && mood ? studioPalettes[mood] : resolveStudioPalette(realtime)
    return {
      ...source,
      background: bay === 'typewriter' ? '#15171a' : realtime ? palette.background : '#e7e9e5',
      ground: realtime ? palette.ground : '#d8dcd5',
      ambient:
        bay === 'typewriter'
          ? 0.28
          : realtime
            ? realtimeReference.supplementalLights.ambient
            : 0.16,
      environmentIntensity:
        bay === 'typewriter' ? 0.58 : realtime ? realtimeReference.environment.intensity : 0.9,
      exposure: 1,
      // Delta directional fills produced subpixel HDR peaks in the mirror.
      // The realtime reference retains the three authored finite softboxes.
      key: {
        position: [-2.5, 5, 1.5],
        color: '#fff9ef',
        intensity: realtime ? realtimeReference.supplementalLights.key : 0.75,
      },
      rim: {
        position: [3, 3, -2],
        color: '#eef3ff',
        intensity: realtime ? realtimeReference.supplementalLights.rim : 0.35,
      },
    }
  }
  return gallery ? { ...source, background: '#e7e9e5', ground: '#d8dcd5' } : source
}
