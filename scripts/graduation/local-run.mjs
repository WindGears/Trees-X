import { localAuditOrigin } from '../reventon-performance/audit-origin.mjs'

export const base = localAuditOrigin(process.env.CHECK_URL ?? 'http://127.0.0.1:5181')
export const backend = process.env.GRADUATION_BACKEND ?? 'webgpu'
if (!['webgpu', 'webgl'].includes(backend)) throw Error('Expected webgpu or webgl')
export const pipeline = backend === 'webgpu' ? 'showcase' : 'webgl'
export const label = backend === 'webgpu' ? 'WebGPU' : 'WebGL2'

// Keep timing and interaction tests out of the real exploration totals.
// No product data, GLB, material or renderer is replaced by this rule.
export async function readOnly(context) {
  await context.route('**/api/**', async (route) => {
    const request = route.request()
    if (['GET', 'HEAD'].includes(request.method())) return route.continue()
    if (request.method() === 'POST' && request.url() === base + '/api/v1/explorations')
      return route.fulfill({ status: 204 })
    return route.abort('blockedbyclient')
  })
}
