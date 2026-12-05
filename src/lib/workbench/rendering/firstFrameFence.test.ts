import { describe, expect, it, vi } from 'vitest'
import type { WorkbenchRenderer } from './rendererTypes'
import { captureFirstFrameFence } from './firstFrameFence'

function deferred() {
  let resolve!: () => void, reject!: (error: Error) => void
  const promise = new Promise<void>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

function fixture() {
  const native = deferred(),
    events: string[] = [],
    queue = {
      onSubmittedWorkDone: vi.fn(function (this: unknown) {
        expect(this).toBe(queue)
        events.push('captured')
        return native.promise
      }),
    },
    device = { queue },
    backend = { isWebGPUBackend: true, device },
    host = {
      isWebGPURenderer: true,
      initialized: true,
      backend,
      init: vi.fn(),
      render: vi.fn(),
      setAnimationLoop: vi.fn(),
    }
  return {
    native,
    events,
    queue,
    device,
    backend,
    host,
    renderer: host as unknown as WorkbenchRenderer,
  }
}

describe('first submitted frame queue fence', () => {
  it('captures the current prefix synchronously with the original queue owner and Promise', async () => {
    const f = fixture()
    f.events.push('before')
    const fence = captureFirstFrameFence(f.renderer)
    f.events.push('returned')
    expect(f.events).toEqual(['before', 'captured', 'returned'])
    expect(fence).toBe(f.native.promise)
    expect(f.queue.onSubmittedWorkDone).toHaveBeenCalledExactlyOnceWith()
    await Promise.resolve()
    expect(f.queue.onSubmittedWorkDone).toHaveBeenCalledOnce()
    let complete = false
    void fence!.then(() => (complete = true))
    await Promise.resolve()
    expect(complete).toBe(false)
    f.native.resolve()
    await expect(fence).resolves.toBeUndefined()
    expect(complete).toBe(true)
    expect(f.host.init).not.toHaveBeenCalled()
    expect(f.host.render).not.toHaveBeenCalled()
    expect(f.host.setAnimationLoop).not.toHaveBeenCalled()
  })

  it('leaves WebGL unchanged without inspecting a GPU backend or initializing anything', () => {
    const init = vi.fn(),
      backend = vi.fn(() => {
        throw new Error('WebGL must not inspect a GPU backend')
      }),
      host = { isWebGLRenderer: true, init }
    Object.defineProperty(host, 'backend', { get: backend })
    expect(captureFirstFrameFence(host as unknown as WorkbenchRenderer)).toBeNull()
    expect(backend).not.toHaveBeenCalled()
    expect(init).not.toHaveBeenCalled()
  })

  it.each(['renderer', 'initialization'] as const)(
    'rejects an invalid %s before capturing',
    (kind) => {
      const f = fixture()
      if (kind === 'renderer') f.host.isWebGPURenderer = false
      else f.host.initialized = false
      expect(() => captureFirstFrameFence(f.renderer)).toThrow('initialized Three r185 WebGPU')
      expect(f.queue.onSubmittedWorkDone).not.toHaveBeenCalled()
      expect(f.host.init).not.toHaveBeenCalled()
    },
  )

  it.each([undefined, null, false, [], {}, { isWebGPUBackend: false }])(
    'rejects a missing or non-native backend (%j) rather than silently choosing WebGL',
    (backend) => {
      const f = fixture()
      Reflect.set(f.host, 'backend', backend)
      expect(() => captureFirstFrameFence(f.renderer)).toThrow('native WebGPU backend')
      expect(f.queue.onSubmittedWorkDone).not.toHaveBeenCalled()
    },
  )

  it.each(['missing device', 'missing queue', 'missing method', 'nonfunction method'] as const)(
    'rejects the changed native queue shape: %s',
    (kind) => {
      const f = fixture()
      if (kind === 'missing device') Reflect.set(f.backend, 'device', undefined)
      if (kind === 'missing queue') Reflect.set(f.device, 'queue', undefined)
      if (kind === 'missing method') Reflect.deleteProperty(f.queue, 'onSubmittedWorkDone')
      if (kind === 'nonfunction method') Reflect.set(f.queue, 'onSubmittedWorkDone', 1)
      expect(() => captureFirstFrameFence(f.renderer)).toThrow('native GPU queue')
    },
  )

  it('propagates a synchronous native queue error without wrapping or retrying it', () => {
    const f = fixture(),
      failure = new Error('native queue unavailable')
    f.queue.onSubmittedWorkDone.mockImplementationOnce(() => {
      throw failure
    })
    expect(() => captureFirstFrameFence(f.renderer)).toThrow(failure)
    expect(f.queue.onSubmittedWorkDone).toHaveBeenCalledOnce()
  })

  it.each(['queue rejected', 'device lost'])(
    'preserves the original asynchronous error when %s',
    async (reason) => {
      const f = fixture(),
        failure = new Error(reason),
        fence = captureFirstFrameFence(f.renderer),
        rejected = expect(fence).rejects.toBe(failure)
      f.native.reject(failure)
      await rejected
      expect(f.queue.onSubmittedWorkDone).toHaveBeenCalledOnce()
    },
  )

  it('rejects a non-Promise result without creating a substitute fence or retry loop', () => {
    const f = fixture()
    Reflect.set(
      f.queue,
      'onSubmittedWorkDone',
      vi.fn(() => undefined),
    )
    expect(() => captureFirstFrameFence(f.renderer)).toThrow('completion interface changed')
    expect(f.queue.onSubmittedWorkDone).toHaveBeenCalledOnce()
  })

  it('captures exactly one independent prefix for each explicit call', async () => {
    const f = fixture(),
      second = deferred()
    f.queue.onSubmittedWorkDone
      .mockReturnValueOnce(f.native.promise)
      .mockReturnValueOnce(second.promise)
    const first = captureFirstFrameFence(f.renderer),
      next = captureFirstFrameFence(f.renderer)
    expect(first).toBe(f.native.promise)
    expect(next).toBe(second.promise)
    expect(f.queue.onSubmittedWorkDone).toHaveBeenCalledTimes(2)
    f.native.resolve()
    await expect(first).resolves.toBeUndefined()
    second.resolve()
    await expect(next).resolves.toBeUndefined()
    expect(f.queue.onSubmittedWorkDone).toHaveBeenCalledTimes(2)
  })
})
