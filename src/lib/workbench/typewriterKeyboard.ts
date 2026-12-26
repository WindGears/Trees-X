import { createTypewriterAudio, type TypewriterAudio } from './typewriterAudio'

export interface TypewriterKeyResolution {
  channel: string
  sound: 'key' | 'space' | 'bell'
  pitchIndex: number
}

const INDEXED_CODES: readonly string[] = [
  // Row 1 (0..11)
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'Digit0',
  'Minus',
  'Equal',
  // Row 2 (12..22)
  'KeyQ',
  'KeyW',
  'KeyE',
  'KeyR',
  'KeyT',
  'KeyY',
  'KeyU',
  'KeyI',
  'KeyO',
  'KeyP',
  'BracketLeft',
  // Row 3 (23..33)
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyF',
  'KeyG',
  'KeyH',
  'KeyJ',
  'KeyK',
  'KeyL',
  'Semicolon',
  'Quote',
  // Row 4 (34..43)
  'KeyZ',
  'KeyX',
  'KeyC',
  'KeyV',
  'KeyB',
  'KeyN',
  'KeyM',
  'Comma',
  'Period',
  'Slash',
]

const KEY_MAP = new Map<string, TypewriterKeyResolution>(
  INDEXED_CODES.map((code, index) => [
    code,
    { channel: `__strike_idx_${index}`, sound: 'key', pitchIndex: index },
  ]),
)

KEY_MAP.set('Space', { channel: '__strike_node_part-114', sound: 'space', pitchIndex: 0 })
KEY_MAP.set('Backspace', { channel: '__strike_node_part-056', sound: 'key', pitchIndex: 2 })
KEY_MAP.set('Tab', { channel: '__strike_node_part-068', sound: 'key', pitchIndex: 4 })
KEY_MAP.set('CapsLock', { channel: '__strike_node_part-069', sound: 'key', pitchIndex: 3 })
KEY_MAP.set('Backquote', { channel: '__strike_node_part-081', sound: 'key', pitchIndex: 1 })
KEY_MAP.set('ShiftLeft', { channel: '__strike_node_part-082', sound: 'key', pitchIndex: 5 })
KEY_MAP.set('ShiftRight', { channel: '__strike_node_part-093', sound: 'key', pitchIndex: 6 })
KEY_MAP.set('Enter', { channel: '__strike_return', sound: 'bell', pitchIndex: 0 })

const STAGE_ZOOM_KEYS = new Set(['+', '=', '-', '_'])
const REPEAT_THROTTLE_MS = 75

export function resolveTypewriterKey(code: string): TypewriterKeyResolution | undefined {
  return KEY_MAP.get(code)
}

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || typeof Element === 'undefined' || !(target instanceof Element)) return false
  return Boolean(
    target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'),
  )
}

export function isInteractiveControlTarget(target: EventTarget | null): boolean {
  if (!target || typeof Element === 'undefined' || !(target instanceof Element)) return false
  return Boolean(target.closest('button, a, [role="button"], summary'))
}

export function createTypewriterKeyboardBridge(options: {
  enabled: () => boolean
  muted: () => boolean
  onStrike: (channel: string) => void
  target?: Window
  audio?: TypewriterAudio
}): { dispose(): void } {
  const target = options.target ?? (typeof window !== 'undefined' ? window : undefined)
  const ownsAudio = !options.audio
  const audio = options.audio ?? createTypewriterAudio()
  const lastRepeatAt = new Map<string, number>()
  let disposed = false

  function onKeyDown(event: KeyboardEvent) {
    if (disposed || !options.enabled()) return
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    if (isEditableKeyboardTarget(event.target)) return
    if (
      STAGE_ZOOM_KEYS.has(event.key) &&
      typeof Element !== 'undefined' &&
      event.target instanceof Element &&
      event.target.matches('.wb-stage')
    ) {
      return
    }
    const resolved = resolveTypewriterKey(event.code)
    if (!resolved) return
    if (
      (event.code === 'Space' || event.code === 'Enter') &&
      isInteractiveControlTarget(event.target)
    ) {
      return
    }
    if (event.code === 'Space') event.preventDefault()
    const now = performance.now()
    if (event.repeat) {
      const prev = lastRepeatAt.get(event.code) ?? -Infinity
      if (now - prev < REPEAT_THROTTLE_MS) return
    }
    lastRepeatAt.set(event.code, now)
    if (resolved.channel) options.onStrike(resolved.channel)
    if (!options.muted()) {
      if (resolved.sound === 'space') audio.spacebar()
      else if (resolved.sound === 'bell') audio.bell()
      else audio.keystroke(resolved.pitchIndex)
    }
  }

  target?.addEventListener('keydown', onKeyDown)

  return {
    dispose() {
      if (disposed) return
      disposed = true
      target?.removeEventListener('keydown', onKeyDown)
      lastRepeatAt.clear()
      if (ownsAudio) audio.dispose()
    },
  }
}
