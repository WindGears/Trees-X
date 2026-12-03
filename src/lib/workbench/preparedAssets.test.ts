import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearPreparedAssets,
  preparedAssetCacheName,
  preparedAssetsAvailable,
  putPreparedAsset,
  readPreparedAsset,
  removePreparedAsset,
} from './preparedAssets'
import { loadBundle, sha256, type AssetBundle } from './assetBundle'
import { openAssetSession } from './assetSession'
import { verifiedByteResidency } from './assetResidency'

class MemoryCache {
  entries = new Map<string, Response>()
  beforePut?: () => Promise<void>
  beforeMatch?: () => Promise<void>
  match = vi.fn(async (url: string) => {
    await this.beforeMatch?.()
    return this.entries.get(url)?.clone()
  })
  put = vi.fn(async (url: string, response: Response) => {
    await this.beforePut?.()
    this.entries.set(url, response.clone())
  })
  delete = vi.fn(async (url: string) => this.entries.delete(url))
}

class MemoryStorage {
  entries = new Map<string, MemoryCache>()
  open = vi.fn(async (name: string) => {
    let cache = this.entries.get(name)
    if (!cache) {
      cache = new MemoryCache()
      this.entries.set(name, cache)
    }
    return cache
  })
  delete = vi.fn(async (name: string) => this.entries.delete(name))
}

const signal = () => new AbortController().signal
const encode = (value: string) => new TextEncoder().encode(value).buffer
async function fixture() {
  const storage = new MemoryStorage()
  vi.stubGlobal('caches', storage)
  vi.stubGlobal('location', { origin: 'http://127.0.0.1:5184', protocol: 'http:' })
  const data = encode('verified model bytes'),
    ref = { url: '/models/car/model.glb', bytes: data.byteLength, sha256: await sha256(data) },
    read = { ...ref, maxBytes: ref.bytes }
  return { storage, data, ref, read, cache: await storage.open(preparedAssetCacheName) }
}

afterEach(() => vi.unstubAllGlobals())

describe('explicitly prepared source byte cache', () => {
  it('stores only a verified binary body and rechecks its source, length and hash on read', async () => {
    const f = await fixture()
    await putPreparedAsset(f.ref, f.data, signal())
    expect(await readPreparedAsset(f.read, signal())).toEqual(f.data)
    const response = [...f.cache.entries.values()][0]!
    expect(response.headers.get('Content-Type')).toBe('application/octet-stream')
    expect(response.headers.has('Set-Cookie')).toBe(false)
    expect(response.headers.has('Authorization')).toBe(false)
    expect(await readPreparedAsset({ ...f.read, bytes: undefined }, signal())).toEqual(f.data)
  })

  it.each([
    'https://foreign.invalid/model.glb',
    '//foreign.invalid/model.glb',
    '/models/../escape',
    '/models/a?secret=x',
    'model.glb',
  ])('rejects non-local asset input %s before touching storage', async (url) => {
    const f = await fixture()
    f.storage.open.mockClear()
    await expect(readPreparedAsset({ ...f.read, url }, signal())).rejects.toThrow()
    await expect(putPreparedAsset({ ...f.ref, url }, f.data, signal())).rejects.toThrow()
    await expect(removePreparedAsset({ ...f.ref, url }, signal())).rejects.toThrow()
    expect(f.storage.open).not.toHaveBeenCalled()
  })

  it('isolates two digest versions of the same source URL', async () => {
    const f = await fixture(),
      next = encode('next verified bytes'),
      ref = { ...f.ref, bytes: next.byteLength, sha256: await sha256(next) }
    await putPreparedAsset(f.ref, f.data, signal())
    await putPreparedAsset(ref, next, signal())
    expect(f.cache.entries.size).toBe(2)
    expect(await readPreparedAsset(f.read, signal())).toEqual(f.data)
    expect(await readPreparedAsset({ ...ref, maxBytes: ref.bytes }, signal())).toEqual(next)
    await removePreparedAsset(f.ref, signal())
    expect(await readPreparedAsset(f.read, signal())).toBeUndefined()
    expect(await readPreparedAsset({ ...ref, maxBytes: ref.bytes }, signal())).toEqual(next)
  })

  it.each(['body', 'source', 'size', 'hash', 'oversized', 'failed body'])(
    'deletes corrupt cached %s and treats it as a miss',
    async (defect) => {
      const f = await fixture()
      await putPreparedAsset(f.ref, f.data, signal())
      const [url, original] = [...f.cache.entries][0]!,
        headers = new Headers(original.headers)
      if (defect === 'source') headers.set('X-Trees-Prepared-Source', '/different.glb')
      if (defect === 'size') headers.set('X-Trees-Prepared-Bytes', String(f.data.byteLength + 1))
      if (defect === 'hash') headers.set('X-Trees-Prepared-Sha256', '0'.repeat(64))
      if (defect === 'oversized') headers.set('X-Trees-Prepared-Bytes', '99999999')
      const response = new Response(defect === 'body' ? encode('corrupt') : f.data, { headers })
      f.cache.entries.set(url, response)
      if (defect === 'failed body') {
        vi.spyOn(response, 'arrayBuffer').mockRejectedValueOnce(new Error('disk read failed'))
        f.cache.match.mockResolvedValueOnce(response)
      }
      expect(await readPreparedAsset(f.read, signal())).toBeUndefined()
      expect(f.cache.entries.size).toBe(0)
    },
  )

  it('refuses a mismatched body without opening storage for a write', async () => {
    const f = await fixture()
    f.storage.open.mockClear()
    await expect(putPreparedAsset({ ...f.ref, bytes: 1 }, f.data, signal())).rejects.toThrow(
      '校验失败',
    )
    await expect(
      putPreparedAsset({ ...f.ref, sha256: '0'.repeat(64) }, f.data, signal()),
    ).rejects.toThrow('校验失败')
    expect(f.storage.open).not.toHaveBeenCalled()
  })

  it('returns a miss when CacheStorage is unavailable or permission is denied', async () => {
    const f = await fixture()
    vi.stubGlobal('caches', undefined)
    expect(preparedAssetsAvailable()).toBe(false)
    expect(await readPreparedAsset(f.read, signal())).toBeUndefined()
    await expect(putPreparedAsset(f.ref, f.data, signal())).rejects.toThrow('无法保存')
    vi.stubGlobal('caches', f.storage)
    f.storage.open.mockRejectedValue(new DOMException('Denied', 'SecurityError'))
    expect(await readPreparedAsset(f.read, signal())).toBeUndefined()
    await expect(putPreparedAsset(f.ref, f.data, signal())).rejects.toThrow('存储权限')
  })

  it('reports an actual storage quota failure instead of claiming preparation succeeded', async () => {
    const f = await fixture()
    f.cache.put.mockRejectedValueOnce(new DOMException('Full', 'QuotaExceededError'))
    await expect(putPreparedAsset(f.ref, f.data, signal())).rejects.toThrow('存储空间不足')
    expect(f.cache.entries.size).toBe(0)
  })

  it('cleans a native put that completes after cancellation and never reports success', async () => {
    const f = await fixture(),
      abort = new AbortController()
    f.cache.beforePut = async () => {
      abort.abort()
    }
    await expect(putPreparedAsset(f.ref, f.data, abort.signal)).rejects.toThrow()
    expect(f.cache.put).toHaveBeenCalledOnce()
    expect(f.cache.delete).toHaveBeenCalledOnce()
    expect(f.cache.entries.size).toBe(0)
  })

  it('serializes a successor behind old native put cancellation cleanup for the same key', async () => {
    const f = await fixture(),
      old = new AbortController()
    let finishOld!: () => void,
      first = true
    f.cache.beforePut = async () => {
      if (!first) return
      first = false
      await new Promise<void>((resolve) => {
        finishOld = resolve
      })
    }
    const pending = putPreparedAsset(f.ref, f.data, old.signal),
      rejected = expect(pending).rejects.toThrow()
    await vi.waitFor(() => expect(finishOld).toBeTypeOf('function'))
    const successor = putPreparedAsset(f.ref, f.data, signal())
    await new Promise<void>((resolve) => setTimeout(resolve, 10))
    expect(f.cache.put).toHaveBeenCalledOnce()
    old.abort()
    finishOld()
    await rejected
    await successor
    expect(await readPreparedAsset(f.read, signal())).toEqual(f.data)
    expect(f.cache.delete).toHaveBeenCalledOnce()
    expect(f.cache.put).toHaveBeenCalledTimes(2)
  })

  it('rejects an already-cancelled lookup and a cancelled late response', async () => {
    const f = await fixture(),
      abort = new AbortController()
    await putPreparedAsset(f.ref, f.data, signal())
    abort.abort()
    await expect(readPreparedAsset(f.read, abort.signal)).rejects.toThrow()
    const late = new AbortController()
    f.cache.beforeMatch = async () => {
      late.abort()
    }
    await expect(readPreparedAsset(f.read, late.signal)).rejects.toThrow()
  })

  it('keeps damaged-read cleanup ahead of a newer successful write of the same key', async () => {
    const f = await fixture()
    await putPreparedAsset(f.ref, f.data, signal())
    const old = [...f.cache.entries.values()][0]!,
      corrupt = new Response(encode('corrupt'), { headers: old.headers })
    let finishRead!: () => void
    vi.spyOn(corrupt, 'arrayBuffer').mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        finishRead = resolve
      })
      return encode('corrupt')
    })
    f.cache.match.mockResolvedValueOnce(corrupt)
    const reading = readPreparedAsset(f.read, signal())
    await vi.waitFor(() => expect(finishRead).toBeTypeOf('function'))
    const writing = putPreparedAsset(f.ref, f.data, signal())
    await new Promise<void>((resolve) => setTimeout(resolve, 10))
    expect(f.cache.put).toHaveBeenCalledOnce()
    finishRead()
    expect(await reading).toBeUndefined()
    await writing
    expect(await readPreparedAsset(f.read, signal())).toEqual(f.data)
  })

  it('waits for an in-flight namespace clear before opening a cache for a new write', async () => {
    const f = await fixture()
    let finishClear!: () => void
    f.storage.delete.mockImplementationOnce(async (name) => {
      await new Promise<void>((resolve) => {
        finishClear = resolve
      })
      return f.storage.entries.delete(name)
    })
    const clearing = clearPreparedAssets(signal())
    await vi.waitFor(() => expect(finishClear).toBeTypeOf('function'))
    const writing = putPreparedAsset(f.ref, f.data, signal())
    await new Promise<void>((resolve) => setTimeout(resolve, 10))
    expect(f.cache.put).not.toHaveBeenCalled()
    finishClear()
    await clearing
    await writing
    expect(f.storage.entries.get(preparedAssetCacheName)).not.toBe(f.cache)
    expect(await readPreparedAsset(f.read, signal())).toEqual(f.data)
  })

  it('clears only its own named cache and rejects a late native put after clearing', async () => {
    const f = await fixture()
    await f.storage.open('other-application-assets')
    f.cache.beforePut = async () => {
      await clearPreparedAssets(signal())
    }
    await expect(putPreparedAsset(f.ref, f.data, signal())).rejects.toThrow()
    expect(f.cache.entries.size).toBe(0)
    expect(f.storage.entries.has('other-application-assets')).toBe(true)
    expect(f.storage.delete.mock.calls).toEqual([[preparedAssetCacheName]])
  })

  it.each(['streaming', 'legacy'])(
    'feeds the actual %s loader without model or manifest network transfer and keeps residency bounded',
    async (mode) => {
      const f = await fixture(),
        file = {
          path: 'model.glb',
          bytes: f.data.byteLength,
          sha256: f.ref.sha256,
          role: 'model' as const,
        },
        bundle: AssetBundle = {
          schemaVersion: 1,
          id: 'prepared',
          version: 1,
          entry: file.path,
          files: [file],
          budget: { maxBytes: file.bytes, maxTriangles: 100 },
          provenance: { author: 'test', source: 'test', license: 'test', redistribution: 'test' },
        },
        manifest = encode(JSON.stringify(bundle)),
        ref = {
          id: bundle.id,
          version: 1,
          manifest: '/models/car/manifest.json',
          sha256: await sha256(manifest),
        }
      await putPreparedAsset(f.ref, f.data, signal())
      await putPreparedAsset(
        { url: ref.manifest, bytes: manifest.byteLength, sha256: ref.sha256 },
        manifest,
        signal(),
      )
      const fetcher = vi.fn()
      vi.stubGlobal('fetch', fetcher)
      if (mode === 'streaming') {
        const session = await openAssetSession(ref, signal(), vi.fn())
        expect(await session.read(file.path)).toEqual(f.data)
        expect(verifiedByteResidency.bytes).toBe(file.bytes)
        session.release(file.path)
        session.dispose()
      } else {
        expect((await loadBundle(ref, signal(), vi.fn())).bytes.get(file.path)).toEqual(f.data)
      }
      expect(fetcher).not.toHaveBeenCalled()
      expect(verifiedByteResidency.bytes).toBe(0)
    },
  )

  it('falls back to the ordinary verified network loader after a corrupt cache entry', async () => {
    const f = await fixture(),
      bundle: AssetBundle = {
        schemaVersion: 1,
        id: 'fallback',
        version: 1,
        entry: 'model.glb',
        files: [
          { path: 'model.glb', bytes: f.data.byteLength, sha256: f.ref.sha256, role: 'model' },
        ],
        budget: { maxBytes: f.data.byteLength, maxTriangles: 100 },
        provenance: { author: 'test', source: 'test', license: 'test', redistribution: 'test' },
      },
      manifest = encode(JSON.stringify(bundle)),
      ref = {
        id: bundle.id,
        version: 1,
        manifest: '/models/car/manifest.json',
        sha256: await sha256(manifest),
      }
    await putPreparedAsset(f.ref, f.data, signal())
    const [url, response] = [...f.cache.entries][0]!
    f.cache.entries.set(url, new Response(encode('broken'), { headers: response.headers }))
    const fetcher = vi.fn(
      async (path: string) => new Response(path.endsWith('manifest.json') ? manifest : f.data),
    )
    vi.stubGlobal('fetch', fetcher)
    const session = await openAssetSession(ref, signal(), vi.fn())
    expect(await session.read('model.glb')).toEqual(f.data)
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual([ref.manifest, f.ref.url])
    expect(f.cache.entries.size).toBe(0)
    session.dispose()
    expect(verifiedByteResidency.bytes).toBe(0)
  })
})
