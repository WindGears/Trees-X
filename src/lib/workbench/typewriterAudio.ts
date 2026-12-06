export interface TypewriterAudio {
  keystroke(pitchIndex?: number): void
  spacebar(): void
  bell(): void
  setMuted(muted: boolean): void
  isMuted(): boolean
  dispose(): void
}

type AudioContextCtor = typeof AudioContext

function resolveAudioContextCtor(): AudioContextCtor | undefined {
  const scope = globalThis as typeof globalThis & { webkitAudioContext?: AudioContextCtor }
  if (scope.AudioContext) return scope.AudioContext
  if (scope.webkitAudioContext) return scope.webkitAudioContext
  if (typeof window !== 'undefined') {
    const win = window as Window & {
      AudioContext?: AudioContextCtor
      webkitAudioContext?: AudioContextCtor
    }
    return win.AudioContext ?? win.webkitAudioContext
  }
  return undefined
}

export function createTypewriterAudio(): TypewriterAudio {
  let ctx: AudioContext | undefined
  let noiseBuffer: AudioBuffer | undefined
  let muted = false
  let disposed = false

  function ensureContext(): AudioContext | undefined {
    if (disposed || muted) return undefined
    if (!ctx) {
      const Ctor = resolveAudioContextCtor()
      if (!Ctor) return undefined
      try {
        ctx = new Ctor()
      } catch {
        return undefined
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }
    return ctx
  }

  function getNoiseBuffer(audio: AudioContext): AudioBuffer {
    if (noiseBuffer) return noiseBuffer
    const length = Math.max(1, Math.floor(audio.sampleRate * 0.05))
    const buffer = audio.createBuffer(1, length, audio.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    noiseBuffer = buffer
    return buffer
  }

  function playNoiseClick(
    audio: AudioContext,
    now: number,
    centerFreq: number,
    q: number,
    peakGain: number,
    durationSec: number,
  ) {
    const source = audio.createBufferSource()
    source.buffer = getNoiseBuffer(audio)
    const filter = audio.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(centerFreq, now)
    filter.Q.setValueAtTime(q, now)
    const gain = audio.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(audio.destination)
    source.start(now)
    source.stop(now + durationSec + 0.004)
  }

  function playTonePulse(
    audio: AudioContext,
    now: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    peakGain: number,
    durationSec: number,
  ) {
    const osc = audio.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(startFreq, now)
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec)
    const gain = audio.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
    osc.connect(gain)
    gain.connect(audio.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.004)
  }

  return {
    keystroke(pitchIndex = 0) {
      const audio = ensureContext()
      if (!audio) return
      const now = audio.currentTime
      const safeIndex = Number.isFinite(pitchIndex) ? Math.abs(Math.trunc(pitchIndex)) : 0
      const centerFreq = 1800 + (safeIndex % 11) * 75
      playNoiseClick(audio, now, centerFreq, 2.5, 0.14, 0.022)
      playTonePulse(audio, now, 'triangle', 140, 62, 0.12, 0.026)
    },

    spacebar() {
      const audio = ensureContext()
      if (!audio) return
      const now = audio.currentTime
      playNoiseClick(audio, now, 920, 1.8, 0.13, 0.034)
      playTonePulse(audio, now, 'sine', 95, 48, 0.16, 0.034)
    },

    bell() {
      const audio = ensureContext()
      if (!audio) return
      const now = audio.currentTime
      const fundamental = audio.createOscillator()
      fundamental.type = 'sine'
      fundamental.frequency.setValueAtTime(1760, now)
      const fundGain = audio.createGain()
      fundGain.gain.setValueAtTime(0.0001, now)
      fundGain.gain.exponentialRampToValueAtTime(0.085, now + 0.003)
      fundGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52)
      fundamental.connect(fundGain)
      fundGain.connect(audio.destination)
      fundamental.start(now)
      fundamental.stop(now + 0.54)

      const partial = audio.createOscillator()
      partial.type = 'sine'
      partial.frequency.setValueAtTime(3520, now)
      const partGain = audio.createGain()
      partGain.gain.setValueAtTime(0.0001, now)
      partGain.gain.exponentialRampToValueAtTime(0.032, now + 0.002)
      partGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
      partial.connect(partGain)
      partGain.connect(audio.destination)
      partial.start(now)
      partial.stop(now + 0.36)
    },

    setMuted(next: boolean) {
      muted = Boolean(next)
    },

    isMuted() {
      return muted
    },

    dispose() {
      if (disposed) return
      disposed = true
      noiseBuffer = undefined
      const active = ctx
      ctx = undefined
      if (active && active.state !== 'closed') {
        void active.close().catch(() => {})
      }
    },
  }
}
