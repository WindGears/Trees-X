// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TypewriterAudio } from './typewriterAudio'
import {
  createTypewriterKeyboardBridge,
  isEditableKeyboardTarget,
  isInteractiveControlTarget,
  resolveTypewriterKey,
} from './typewriterKeyboard'

function createAudioMock(): TypewriterAudio {
  let muted = false
  return {
    keystroke: vi.fn(),
    spacebar: vi.fn(),
    bell: vi.fn(),
    setMuted: vi.fn((next: boolean) => {
      muted = next
    }),
    isMuted: () => muted,
    dispose: vi.fn(),
  }
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('typewriter key resolution', () => {
  it('maps all 44 indexed keys and 7 control keys plus Enter bell', () => {
    const rows = [
      [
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
      ],
      [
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
      ],
      [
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
      ],
      ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'],
    ].flat()
    expect(rows).toHaveLength(44)
    rows.forEach((code, index) => {
      expect(resolveTypewriterKey(code)).toEqual({
        channel: `__strike_idx_${index}`,
        sound: 'key',
        pitchIndex: index,
      })
    })
    expect(resolveTypewriterKey('Space')).toEqual({
      channel: '__strike_node_part-114',
      sound: 'space',
      pitchIndex: 0,
    })
    expect(resolveTypewriterKey('Backspace')?.channel).toBe('__strike_node_part-056')
    expect(resolveTypewriterKey('Tab')?.channel).toBe('__strike_node_part-068')
    expect(resolveTypewriterKey('CapsLock')?.channel).toBe('__strike_node_part-069')
    expect(resolveTypewriterKey('Backquote')?.channel).toBe('__strike_node_part-081')
    expect(resolveTypewriterKey('ShiftLeft')?.channel).toBe('__strike_node_part-082')
    expect(resolveTypewriterKey('ShiftRight')?.channel).toBe('__strike_node_part-093')
    expect(resolveTypewriterKey('Enter')).toEqual({
      channel: '__strike_return',
      sound: 'bell',
      pitchIndex: 0,
    })
    expect(resolveTypewriterKey('Escape')).toBeUndefined()
  })

  it('detects editable and interactive control targets accurately', () => {
    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    const select = document.createElement('select')
    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    const editableChild = document.createElement('span')
    editable.appendChild(editableChild)
    const nonEditable = document.createElement('div')
    nonEditable.setAttribute('contenteditable', 'false')

    expect(isEditableKeyboardTarget(input)).toBe(true)
    expect(isEditableKeyboardTarget(textarea)).toBe(true)
    expect(isEditableKeyboardTarget(select)).toBe(true)
    expect(isEditableKeyboardTarget(editable)).toBe(true)
    expect(isEditableKeyboardTarget(editableChild)).toBe(true)
    expect(isEditableKeyboardTarget(nonEditable)).toBe(false)
    expect(isEditableKeyboardTarget(null)).toBe(false)

    const button = document.createElement('button')
    const buttonIcon = document.createElement('span')
    button.appendChild(buttonIcon)
    const anchor = document.createElement('a')
    const roleButton = document.createElement('div')
    roleButton.setAttribute('role', 'button')
    const summary = document.createElement('summary')
    const plain = document.createElement('div')

    expect(isInteractiveControlTarget(button)).toBe(true)
    expect(isInteractiveControlTarget(buttonIcon)).toBe(true)
    expect(isInteractiveControlTarget(anchor)).toBe(true)
    expect(isInteractiveControlTarget(roleButton)).toBe(true)
    expect(isInteractiveControlTarget(summary)).toBe(true)
    expect(isInteractiveControlTarget(plain)).toBe(false)
    expect(isInteractiveControlTarget(null)).toBe(false)
  })
})

describe('typewriter keyboard bridge', () => {
  it('triggers strike and audio for keys, spacebar, and bell, respecting mute and disabled', () => {
    let enabled = true
    let muted = false
    const onStrike = vi.fn()
    const audio = createAudioMock()
    const bridge = createTypewriterKeyboardBridge({
      enabled: () => enabled,
      muted: () => muted,
      onStrike,
      audio,
    })

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a', bubbles: true }))
    expect(onStrike).toHaveBeenCalledWith('__strike_idx_23')
    expect(audio.keystroke).toHaveBeenCalledWith(23)

    const spaceEvent = new KeyboardEvent('keydown', {
      code: 'Space',
      key: ' ',
      bubbles: true,
      cancelable: true,
    })
    window.dispatchEvent(spaceEvent)
    expect(spaceEvent.defaultPrevented).toBe(true)
    expect(onStrike).toHaveBeenCalledWith('__strike_node_part-114')
    expect(audio.spacebar).toHaveBeenCalledOnce()

    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true }),
    )
    expect(onStrike).toHaveBeenCalledTimes(3)
    expect(onStrike).toHaveBeenLastCalledWith('__strike_return')
    expect(audio.bell).toHaveBeenCalledOnce()

    muted = true
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', key: 's', bubbles: true }))
    expect(onStrike).toHaveBeenCalledWith('__strike_idx_24')
    expect(audio.keystroke).toHaveBeenCalledTimes(1)

    enabled = false
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd', bubbles: true }))
    expect(onStrike).toHaveBeenCalledTimes(4)

    bridge.dispose()
    bridge.dispose()
    enabled = true
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', bubbles: true }))
    expect(onStrike).toHaveBeenCalledTimes(4)
    expect(audio.dispose).not.toHaveBeenCalled()
  })

  it('preserves modifiers, editable inputs, stage zoom keys, Tab navigation, and control activation', () => {
    const onStrike = vi.fn()
    const audio = createAudioMock()
    const bridge = createTypewriterKeyboardBridge({
      enabled: () => true,
      muted: () => false,
      onStrike,
      audio,
    })

    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyA', key: 'a', ctrlKey: true, bubbles: true }),
    )
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyA', key: 'a', metaKey: true, bubbles: true }),
    )
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyA', key: 'a', altKey: true, bubbles: true }),
    )
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyA', key: 'a', isComposing: true, bubbles: true }),
    )
    expect(onStrike).not.toHaveBeenCalled()

    const input = document.createElement('input')
    document.body.appendChild(input)
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q', bubbles: true }))
    expect(onStrike).not.toHaveBeenCalled()

    const stage = document.createElement('div')
    stage.className = 'wb-stage'
    document.body.appendChild(stage)
    stage.dispatchEvent(new KeyboardEvent('keydown', { code: 'Equal', key: '=', bubbles: true }))
    stage.dispatchEvent(new KeyboardEvent('keydown', { code: 'Equal', key: '+', bubbles: true }))
    stage.dispatchEvent(new KeyboardEvent('keydown', { code: 'Minus', key: '-', bubbles: true }))
    stage.dispatchEvent(new KeyboardEvent('keydown', { code: 'Minus', key: '_', bubbles: true }))
    expect(onStrike).not.toHaveBeenCalled()

    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Minus', key: '-', bubbles: true }),
    )
    expect(onStrike).toHaveBeenCalledWith('__strike_idx_10')

    const tabEvent = new KeyboardEvent('keydown', {
      code: 'Tab',
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    })
    document.body.dispatchEvent(tabEvent)
    expect(tabEvent.defaultPrevented).toBe(false)
    expect(onStrike).toHaveBeenCalledWith('__strike_node_part-068')

    const button = document.createElement('button')
    document.body.appendChild(button)
    const buttonSpace = new KeyboardEvent('keydown', {
      code: 'Space',
      key: ' ',
      bubbles: true,
      cancelable: true,
    })
    button.dispatchEvent(buttonSpace)
    button.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true }),
    )
    expect(buttonSpace.defaultPrevented).toBe(false)
    expect(onStrike).toHaveBeenCalledTimes(2)
    expect(audio.bell).not.toHaveBeenCalled()

    bridge.dispose()
  })

  it('throttles held key repeats while keeping Space default prevented', () => {
    let clock = 100
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    const onStrike = vi.fn()
    const audio = createAudioMock()
    const bridge = createTypewriterKeyboardBridge({
      enabled: () => true,
      muted: () => false,
      onStrike,
      audio,
    })

    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: false, cancelable: true }),
    )
    expect(onStrike).toHaveBeenCalledTimes(1)

    clock = 130
    const heldSpace = new KeyboardEvent('keydown', {
      code: 'Space',
      key: ' ',
      repeat: true,
      cancelable: true,
    })
    window.dispatchEvent(heldSpace)
    expect(heldSpace.defaultPrevented).toBe(true)
    expect(onStrike).toHaveBeenCalledTimes(1)

    clock = 180
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: true, cancelable: true }),
    )
    expect(onStrike).toHaveBeenCalledTimes(2)

    bridge.dispose()
  })
})
