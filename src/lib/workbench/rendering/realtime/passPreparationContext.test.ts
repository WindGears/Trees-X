import { PerspectiveCamera, RenderTarget, Scene, Vector2 } from 'three'
import { context, mrt, pass, vec4 } from 'three/tsl'
import { describe, expect, it, vi } from 'vitest'
import { resolvePassPreparationContext } from './passPreparationContext'

function readFlow(node: unknown): unknown {
  if (!node || typeof node !== 'object') throw new Error('Expected a context node')
  const read: unknown = Reflect.get(node, 'getFlowContextData')
  if (typeof read !== 'function') throw new Error('Context flow reader is unavailable')
  const value: unknown = Reflect.apply(read, node, [])
  if (!value || typeof value !== 'object') throw new Error('Expected context flow data')
  return value
}

function fixture() {
  const input = pass(new Scene(), new PerspectiveCamera()),
    parent = context({ rendererValue: 'parent', override: 'parent' }),
    retained = new RenderTarget(2, 2),
    initialMrt = mrt({ output: vec4(1) })
  let target: RenderTarget | null = retained,
    activeMrt: ReturnType<typeof mrt> | null = initialMrt
  const renderer = {
    autoClear: false,
    transparent: true,
    opaque: false,
    contextNode: parent,
    getOutputRenderTarget: () => null,
    getDrawingBufferSize: (size: Vector2) => size.set(1440, 1000),
    getRenderTarget: () => target,
    getMRT: () => activeMrt,
    setRenderTarget: (value: RenderTarget | null) => {
      target = value
    },
    setMRT: (value: typeof activeMrt) => {
      activeMrt = value
    },
    render: vi.fn(),
  }
  input.contextNode = context({ passValue: 'surface', override: 'pass' })
  const frame = { renderer } as unknown as Parameters<typeof input.updateBefore>[0]
  return {
    input,
    parent,
    renderer,
    frame,
    resolve: (revision = '185') =>
      resolvePassPreparationContext(input, renderer.contextNode, revision),
    dispose() {
      input.dispose()
      retained.dispose()
    },
  }
}

describe('r185 native pass context identity during preparation', () => {
  it('uses the exact same context as the real updateBefore and preserves renderer context', () => {
    const f = fixture()
    try {
      const prepared = f.resolve(),
        observed: object[] = []
      f.renderer.render.mockImplementation(() => observed.push(f.renderer.contextNode))
      expect(readFlow(prepared)).toEqual({
        rendererValue: 'parent',
        passValue: 'surface',
        override: 'pass',
      })
      f.input.updateBefore(f.frame)
      expect(observed).toEqual([prepared])
      expect(f.resolve()).toBe(prepared)
      expect(f.renderer.contextNode).toBe(f.parent)
      expect(Reflect.get(f.input, '_contextNodeCache')).toEqual({
        version: f.input.version,
        context: prepared,
      })
    } finally {
      f.dispose()
    }
  })

  it('reuses a cache created first by the real updateBefore', () => {
    const f = fixture()
    try {
      let drawn: unknown
      f.renderer.render.mockImplementation(() => {
        drawn = f.renderer.contextNode
      })
      f.input.updateBefore(f.frame)
      expect(f.resolve()).toBe(drawn)
      expect(f.renderer.contextNode).toBe(f.parent)
    } finally {
      f.dispose()
    }
  })

  it('rebuilds on pass version changes and the next actual draw reuses the replacement', () => {
    const f = fixture()
    try {
      const before = f.resolve()
      f.input.contextNode = context({ passValue: 'changed' })
      f.input.needsUpdate = true
      const after = f.resolve(),
        observed: unknown[] = []
      expect(after).not.toBe(before)
      expect(readFlow(after)).toEqual({
        rendererValue: 'parent',
        override: 'parent',
        passValue: 'changed',
      })
      f.renderer.render.mockImplementation(() => observed.push(f.renderer.contextNode))
      f.input.updateBefore(f.frame)
      expect(observed).toEqual([after])
      expect(f.renderer.contextNode).toBe(f.parent)
    } finally {
      f.dispose()
    }
  })

  it('retains the parent identity when the pass has no extra context', () => {
    const f = fixture()
    try {
      f.input.contextNode = null
      expect(f.resolve()).toBe(f.parent)
      expect(Reflect.get(f.input, '_contextNodeCache')).toBeNull()
    } finally {
      f.dispose()
    }
  })

  it.each([
    ['missing cache', undefined],
    ['missing context', { version: 0 }],
    ['invalid version', { version: '0', context: context({}) }],
    ['invalid context', { version: 0, context: {} }],
  ])('rejects changed native cache shape: %s', (_, cached) => {
    const f = fixture()
    try {
      if (cached === undefined) Reflect.deleteProperty(f.input, '_contextNodeCache')
      else Reflect.set(f.input, '_contextNodeCache', cached)
      expect(() => f.resolve()).toThrow(/cache|ContextNode/)
      expect(f.renderer.contextNode).toBe(f.parent)
    } finally {
      f.dispose()
    }
  })

  it('rejects a different Three revision', () => {
    const f = fixture()
    try {
      expect(() => f.resolve('186')).toThrow(/r185/)
      expect(Reflect.get(f.input, '_contextNodeCache')).toBeNull()
    } finally {
      f.dispose()
    }
  })
})
