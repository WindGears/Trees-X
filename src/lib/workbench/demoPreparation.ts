import {
  fetchBundleBytes,
  readBundleManifest,
  type AssetBundle,
  type BundleFile,
} from './assetBundle'
import { verifiedByteResidency } from './assetResidency'
import { downloadWork } from './decodeQueue'
import { isAuditedReventonSource, reventonCandidate } from './reventonCandidate'
import { nativeCarTextureCache } from './reventonPackedCache'
import { productRenderSearch } from './rendering/showcase'
import { putPreparedAsset, readPreparedAsset } from './preparedAssets'
import type { WorkbenchProduct } from './types'

export interface PreparationProgress {
  completed: number
  total: number
  bytes: number
  totalBytes: number
  cachedBytes: number
  format: 'native-bc7' | 'portable-ktx2'
}
type PreparedFile = Pick<BundleFile, 'bytes' | 'sha256'> & { url: string }

/** Only the selected texture branch is prepared; no geometry or GPU device is created. */
export function preparationFiles(
  bundle: AssetBundle,
  base: string,
  substitute?: (file: BundleFile) => Pick<BundleFile, 'path' | 'bytes' | 'sha256'> | undefined,
): PreparedFile[] {
  return bundle.files.map((source) => {
    const file = substitute?.(source) ?? source
    return { url: base + file.path, bytes: file.bytes, sha256: file.sha256 }
  })
}

async function nativeBc7Available(signal: AbortSignal) {
  signal.throwIfAborted()
  // An adapter capability query does not create a device, renderer or render clock.
  const gpu: unknown = Reflect.get(navigator, 'gpu')
  if (!gpu || typeof gpu !== 'object' || !('requestAdapter' in gpu)) return false
  if (typeof gpu.requestAdapter !== 'function') return false
  try {
    const adapter: unknown = await gpu.requestAdapter({ powerPreference: 'high-performance' })
    signal.throwIfAborted()
    if (!adapter || typeof adapter !== 'object' || !('features' in adapter)) return false
    const features = adapter.features
    if (!features || typeof features !== 'object' || !('has' in features)) return false
    if (typeof features.has !== 'function') return false
    return Boolean(
      features.has('texture-compression-bc') && !features.has('texture-compression-astc'),
    )
  } catch {
    signal.throwIfAborted()
    return false
  }
}

export async function prepareCarResources(
  product: WorkbenchProduct,
  signal: AbortSignal,
  report: (progress: PreparationProgress) => void,
) {
  const original = product.presentation.source
  if (original.kind !== 'glb' || !isAuditedReventonSource(original))
    throw new Error('此资源准备工具只支持已核验的汽车资源，当前商品仍可直接进入展示。')
  const source = reventonCandidate(
    original,
    productRenderSearch(original, 'renderPipeline=showcase'),
  )
  if (source.bundle.version !== 2) throw new Error('请先安装并登记汽车 4K 运行资源包。')
  const [{ bundle, base }, native] = await Promise.all([
    readBundleManifest(source.bundle, signal, () => {}),
    nativeBc7Available(signal),
  ])
  signal.throwIfAborted()
  const substitute = native ? nativeCarTextureCache(source.bundle.sha256) : undefined
  const files = preparationFiles(bundle, base, substitute)
  const progress: PreparationProgress = {
    completed: 0,
    total: files.length,
    bytes: 0,
    totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    cachedBytes: 0,
    format: substitute ? 'native-bc7' : 'portable-ktx2',
  }
  report({ ...progress })
  const abort = new AbortController()
  const pending = AbortSignal.any([signal, abort.signal])
  let next = 0
  try {
    await Promise.all(
      Array.from({ length: Math.min(3, files.length) }, async () => {
        while (next < files.length) {
          pending.throwIfAborted()
          const file = files[next++]!
          // Release each completed file, including the 101MB GLB. Waiting for a
          // whole bundle before release would deadlock the shared 256MiB budget.
          const release = await verifiedByteResidency.reserve(file.bytes, pending)
          try {
            let data = await readPreparedAsset({ ...file, maxBytes: file.bytes }, pending)
            if (data) progress.cachedBytes += file.bytes
            else {
              data = await downloadWork(pending, () =>
                fetchBundleBytes(file.url, pending, file.bytes),
              )
              await putPreparedAsset(file, data, pending)
            }
            pending.throwIfAborted()
            progress.completed++
            progress.bytes += file.bytes
            report({ ...progress })
          } finally {
            release()
          }
        }
      }),
    )
    signal.throwIfAborted()
    return { ...progress }
  } catch (error) {
    abort.abort(error)
    throw error
  }
}
