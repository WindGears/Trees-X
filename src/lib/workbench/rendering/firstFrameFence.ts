import { REVISION } from 'three'
import type { WorkbenchRenderer } from './rendererTypes'

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Capture only the work already submitted to this renderer's native queue.
 * This is deliberately synchronous: deferring the queue call would include
 * later work. The host owns its lease, selection checks and input suspension.
 * Completion proves GPU queue progress, not browser presentation.
 */
export function captureFirstFrameFence(renderer: WorkbenchRenderer): Promise<void> | null {
  if ('isWebGLRenderer' in renderer && renderer.isWebGLRenderer === true) return null
  if (
    REVISION !== '185' ||
    Reflect.get(renderer, 'isWebGPURenderer') !== true ||
    Reflect.get(renderer, 'initialized') !== true
  )
    throw new Error('First-frame fence requires an initialized Three r185 WebGPU renderer')
  const backend: unknown = Reflect.get(renderer, 'backend')
  if (!record(backend) || backend.isWebGPUBackend !== true)
    throw new Error('First-frame fence requires the native WebGPU backend')
  const device: unknown = Reflect.get(backend, 'device'),
    queue: unknown = record(device) ? Reflect.get(device, 'queue') : undefined,
    wait: unknown = record(queue) ? Reflect.get(queue, 'onSubmittedWorkDone') : undefined
  if (typeof wait !== 'function')
    throw new Error('First-frame fence requires the renderer native GPU queue')
  const completion: unknown = Reflect.apply(wait, queue, [])
  if (!(completion instanceof Promise))
    throw new Error('First-frame fence queue completion interface changed')
  // Keep native rejection/device-loss errors and the exact captured Promise.
  return completion as Promise<void>
}
