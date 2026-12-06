import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTypewriterAudio } from './typewriterAudio'

interface MockAudioParam {
  setValueAtTime: ReturnType<typeof vi.fn>
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>
}

function createParam(): MockAudioParam {
  return {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  }
}

function createMockAudioContext(state: AudioContextState = 'running') {
  const filters: Array<{ type: BiquadFilterType; frequency: MockAudioParam; Q: MockAudioParam }> =
    []
  const oscillators: Array<{
    type: OscillatorType
    frequency: MockAudioParam
    connect: ReturnType<typeof vi.fn>
    start: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
  }> = []
  const gains: Array<{ gain: MockAudioParam; connect: ReturnType<typeof vi.fn> }> = []
  const buffers: Array<{ getChannelData: ReturnType<typeof vi.fn> }> = []
  const bufferSources: Array<{
    buffer: unknown
    connect: ReturnType<typeof vi.fn>
    start: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
  }> = []

  const instance = {
    state,
    sampleRate: 44100,
    currentTime: 1.25,
    destination: { node: 'destination' },
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {
      instance.state = 'closed'
    }),
    createBuffer: vi.fn((_channels: number, length: number) => {
      const data = new Float32Array(length)
      const buf = { getChannelData: vi.fn(() => data) }
      buffers.push(buf)
      return buf
    }),
    createBufferSource: vi.fn(() => {
      const node = {
        buffer: null as unknown,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
      bufferSources.push(node)
      return node
    }),
    createBiquadFilter: vi.fn(() => {
      const node = {
        type: 'lowpass' as BiquadFilterType,
        frequency: createParam(),
        Q: createParam(),
        connect: vi.fn(),
      }
      filters.push(node)
      return node
    }),
    createOscillator: vi.fn(() => {
      const node = {
        type: 'sine' as OscillatorType,
        frequency: createParam(),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
      oscillators.push(node)
      return node
    }),
    createGain: vi.fn(() => {
      const node = {
        gain: createParam(),
        connect: vi.fn(),
      }
      gains.push(node)
      return node
    }),
  }

  return { instance, filters, oscillators, gains, buffers, bufferSources }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('typewriter Web Audio synthesizer', () => {
  it('no-ops gracefully when AudioContext is unavailable', () => {
    vi.stubGlobal('AudioContext', undefined)
    vi.stubGlobal('webkitAudioContext', undefined)
    const audio = createTypewriterAudio()
    expect(() => {
      audio.keystroke(3)
      audio.spacebar()
      audio.bell()
      audio.setMuted(true)
      expect(audio.isMuted()).toBe(true)
      audio.dispose()
      audio.dispose()
    }).not.toThrow()
  })

  it('lazily initializes AudioContext on first unmuted sound, resumes suspended context, and caches noise buffer', () => {
    const mock = createMockAudioContext('suspended')
    const ctor = vi.fn(function () {
      return mock.instance
    })
    vi.stubGlobal('AudioContext', ctor)

    const audio = createTypewriterAudio()
    expect(ctor).not.toHaveBeenCalled()

    audio.setMuted(true)
    audio.keystroke(0)
    expect(ctor).not.toHaveBeenCalled()

    audio.setMuted(false)
    audio.keystroke(4)
    expect(ctor).toHaveBeenCalledOnce()
    expect(mock.instance.resume).toHaveBeenCalledOnce()
    expect(mock.buffers).toHaveLength(1)
    expect(mock.filters[0]!.type).toBe('bandpass')
    expect(mock.filters[0]!.frequency.setValueAtTime).toHaveBeenCalledWith(1800 + 4 * 75, 1.25)
    expect(mock.oscillators[0]!.frequency.setValueAtTime).toHaveBeenCalledWith(140, 1.25)
    expect(mock.oscillators[0]!.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(
      62,
      1.25 + 0.026,
    )

    audio.keystroke(15)
    expect(ctor).toHaveBeenCalledOnce()
    expect(mock.buffers).toHaveLength(1)
    expect(mock.filters[1]!.frequency.setValueAtTime).toHaveBeenCalledWith(
      1800 + (15 % 11) * 75,
      1.25,
    )

    audio.dispose()
    audio.dispose()
    expect(mock.instance.close).toHaveBeenCalledOnce()
    audio.keystroke(1)
    expect(mock.filters).toHaveLength(2)
  })

  it('supports webkitAudioContext fallback and synthesizes distinct spacebar and bell voices', () => {
    const mock = createMockAudioContext('running')
    const ctor = vi.fn(function () {
      return mock.instance
    })
    vi.stubGlobal('AudioContext', undefined)
    vi.stubGlobal('webkitAudioContext', ctor)

    const audio = createTypewriterAudio()
    audio.spacebar()
    expect(ctor).toHaveBeenCalledOnce()
    expect(mock.filters[0]!.frequency.setValueAtTime).toHaveBeenCalledWith(920, 1.25)
    expect(mock.oscillators[0]!.frequency.setValueAtTime).toHaveBeenCalledWith(95, 1.25)
    expect(mock.oscillators[0]!.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(
      48,
      1.25 + 0.034,
    )

    audio.bell()
    expect(mock.oscillators[1]!.frequency.setValueAtTime).toHaveBeenCalledWith(1760, 1.25)
    expect(mock.oscillators[2]!.frequency.setValueAtTime).toHaveBeenCalledWith(3520, 1.25)
    audio.dispose()
  })
})
