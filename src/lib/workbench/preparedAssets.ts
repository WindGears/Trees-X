import { hash, integer, localPath } from './validation'

/** Compressed source bytes only. No scene, GPU object, identity or credentials. */
export const preparedAssetCacheName = 'trees-x-prepared-assets-v1'
export interface PreparedAssetKey {
  url: string
  sha256: string
}
export interface PreparedAssetRead extends PreparedAssetKey {
  maxBytes: number
  bytes?: number
}
export interface PreparedAssetWrite extends PreparedAssetKey {
  bytes: number
}

const sourceHeader = 'X-Trees-Prepared-Source'
const hashHeader = 'X-Trees-Prepared-Sha256'
const bytesHeader = 'X-Trees-Prepared-Bytes'
let epoch = 0,
  clearing: Promise<void> = Promise.resolve()
const entries = new Map<string, Promise<void>>()

async function withEntry<T>(request: string, signal: AbortSignal, work: () => Promise<T>) {
  const prior = entries.get(request) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>((resolve) => {
    release = resolve
  })
  entries.set(request, current)
  try {
    // Same-key successors wait for native I/O AND cancellation cleanup.
    await prior
    await clearing
    signal.throwIfAborted()
    return await work()
  } finally {
    release()
    if (entries.get(request) === current) entries.delete(request)
  }
}

export function preparedAssetsAvailable() {
  return (
    typeof globalThis.caches !== 'undefined' &&
    ['http:', 'https:'].includes(globalThis.location?.protocol ?? '')
  )
}

function key(ref: PreparedAssetKey) {
  const path = localPath(ref.url),
    digest = hash(ref.sha256)
  return {
    path,
    digest,
    request: () => new URL(`/__trees_x_prepared__/v1/${digest}${path}`, location.origin).href,
  }
}

async function digest(bytes: ArrayBuffer) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
}

/** A cache is an optional byte source. Recheck the body, not just its headers. */
export async function readPreparedAsset(ref: PreparedAssetRead, signal: AbortSignal) {
  signal.throwIfAborted()
  const entry = key(ref),
    maxBytes = integer(ref.maxBytes),
    expected = ref.bytes === undefined ? undefined : integer(ref.bytes)
  if (expected !== undefined && expected > maxBytes) throw new Error('缓存资源预算不匹配')
  if (!preparedAssetsAvailable()) return undefined
  const request = entry.request()
  return withEntry(request, signal, async () => {
    let cache: Cache | undefined
    try {
      cache = await caches.open(preparedAssetCacheName)
      signal.throwIfAborted()
      const response = await cache.match(request)
      signal.throwIfAborted()
      if (!response) return undefined
      const declared = Number(response.headers.get(bytesHeader)),
        metadataValid =
          response.ok &&
          response.headers.get(sourceHeader) === entry.path &&
          response.headers.get(hashHeader) === entry.digest &&
          Number.isSafeInteger(declared) &&
          declared > 0 &&
          declared <= maxBytes &&
          (expected === undefined || declared === expected)
      if (!metadataValid) {
        await cache.delete(request)
        signal.throwIfAborted()
        return undefined
      }
      const bytes = await response.arrayBuffer()
      signal.throwIfAborted()
      const valid = bytes.byteLength === declared && (await digest(bytes)) === entry.digest
      signal.throwIfAborted()
      if (valid) return bytes
      await cache.delete(request)
      signal.throwIfAborted()
      return undefined
    } catch {
      signal.throwIfAborted()
      await cache?.delete(request).catch(() => false)
      signal.throwIfAborted()
      // Cache eviction, permissions and I/O failures never disable normal loading.
      return undefined
    }
  })
}

/** Explicit preparation is the only writer. Native Cache.put cannot be aborted. */
export async function putPreparedAsset(
  ref: PreparedAssetWrite,
  bytes: ArrayBuffer,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const entry = key(ref),
    expected = integer(ref.bytes),
    token = epoch
  if (bytes.byteLength !== expected) throw new Error('准备资源校验失败，未写入缓存')
  // The caller may release its source after this promise settles. Keep a sealed
  // snapshot while CacheStorage performs its non-abortable asynchronous write.
  const sealed = bytes.slice(0),
    actual = await digest(sealed)
  signal.throwIfAborted()
  if (actual !== entry.digest) throw new Error('准备资源校验失败，未写入缓存')
  if (!preparedAssetsAvailable()) throw new Error('此浏览器无法保存演示资源')
  const request = entry.request()
  await withEntry(request, signal, async () => {
    let cache: Cache | undefined,
      written = false
    try {
      if (token !== epoch) throw new Error('演示资源缓存已清除，请重新准备')
      cache = await caches.open(preparedAssetCacheName)
      signal.throwIfAborted()
      if (token !== epoch) throw new Error('演示资源缓存已清除，请重新准备')
      await cache.put(
        request,
        new Response(sealed, {
          headers: {
            'Content-Type': 'application/octet-stream',
            [sourceHeader]: entry.path,
            [hashHeader]: entry.digest,
            [bytesHeader]: String(expected),
          },
        }),
      )
      written = true
      signal.throwIfAborted()
      if (token !== epoch) throw new Error('演示资源缓存已清除，请重新准备')
    } catch (cause) {
      // Same-key successors cannot write until this cancellation cleanup ends.
      if (written) await cache?.delete(request).catch(() => false)
      signal.throwIfAborted()
      if (cause instanceof DOMException && cause.name === 'QuotaExceededError')
        throw new Error('浏览器存储空间不足，演示资源未准备完成', { cause })
      throw new Error('无法保存演示资源，请检查浏览器存储权限后重试', { cause })
    }
  })
}

export async function removePreparedAsset(ref: PreparedAssetKey, signal: AbortSignal) {
  signal.throwIfAborted()
  const entry = key(ref)
  if (!preparedAssetsAvailable()) return false
  return withEntry(entry.request(), signal, async () => {
    const cache = await caches.open(preparedAssetCacheName)
    signal.throwIfAborted()
    const removed = await cache.delete(entry.request())
    signal.throwIfAborted()
    return removed
  })
}

/** Other caches belonging to the same origin are deliberately untouched. */
export async function clearPreparedAssets(signal: AbortSignal) {
  signal.throwIfAborted()
  epoch++
  if (!preparedAssetsAvailable()) return false
  const prior = clearing,
    operation = (async () => {
      await prior
      signal.throwIfAborted()
      const removed = await caches.delete(preparedAssetCacheName)
      signal.throwIfAborted()
      return removed
    })()
  clearing = operation.then(
    () => undefined,
    () => undefined,
  )
  return operation
}
