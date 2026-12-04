import { REVISION } from 'three'
import { type PassNode, type WebGPURenderer } from 'three/webgpu'
import { context } from 'three/tsl'

type RendererContext = WebGPURenderer['contextNode']

function flowContext(node: unknown): Record<string, unknown> {
  if (!node || typeof node !== 'object' || Reflect.get(node, 'isContextNode') !== true)
    throw new Error('Pass preparation requires an inspected r185 ContextNode')
  const read: unknown = Reflect.get(node, 'getFlowContextData')
  if (typeof read !== 'function') throw new Error('Pass preparation context interface changed')
  const value: unknown = Reflect.apply(read, node, [])
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Pass preparation context data changed')
  return value as Record<string, unknown>
}

/** Match PassNode.updateBefore's exact context identity, not just its values.
 * RenderObject's r185 dynamic cache includes renderer.contextNode.id/version;
 * a prewarm-only context causes the real pass to discard the prepared object.
 * The pass remains the sole owner of this cache and recreates it on version cuts.
 */
export function resolvePassPreparationContext(
  pass: PassNode,
  parent: RendererContext,
  revision = REVISION,
): RendererContext {
  if (revision !== '185') throw new Error('Pass preparation context requires inspected Three r185')
  if (pass.contextNode === null) return parent
  if (!Object.hasOwn(pass, '_contextNodeCache') || !Number.isSafeInteger(pass.version))
    throw new Error('Three r185 pass context cache interface changed')
  const cached: unknown = Reflect.get(pass, '_contextNodeCache')
  if (cached !== null) {
    if (
      !cached ||
      typeof cached !== 'object' ||
      !Number.isSafeInteger(Reflect.get(cached, 'version')) ||
      !Object.hasOwn(cached, 'context')
    )
      throw new Error('Three r185 pass context cache shape changed')
    const value: unknown = Reflect.get(cached, 'context')
    flowContext(value)
    if (Reflect.get(cached, 'version') === pass.version) return value as RendererContext
  }
  const merged = context({ ...flowContext(parent), ...flowContext(pass.contextNode) })
  if (!Reflect.set(pass, '_contextNodeCache', { version: pass.version, context: merged }))
    throw new Error('Three r185 pass context cache cannot be initialized')
  return merged
}
