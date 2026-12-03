import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { preparationFiles, prepareCarResources } from './demoPreparation'
import type { AssetBundle } from './assetBundle'
import { fetchBundleBytes, readBundleManifest } from './assetBundle'
import { byteResidency, verifiedByteResidency } from './assetResidency'
import { putPreparedAsset, readPreparedAsset } from './preparedAssets'
import { nativeCarTextureCache } from './reventonPackedCache'
import type { GlbSource, WorkbenchProduct } from './types'

vi.mock('./assetBundle', () => ({ readBundleManifest: vi.fn(), fetchBundleBytes: vi.fn() }))
vi.mock('./preparedAssets', () => ({ readPreparedAsset: vi.fn(), putPreparedAsset: vi.fn() }))
vi.mock('./reventonPackedCache', () => ({ nativeCarTextureCache: vi.fn() }))
vi.mock('./reventonCandidate', async (importOriginal) => {
  const original = await importOriginal<typeof import('./reventonCandidate')>()
  return {
    ...original,
    reventonCandidate: (source: GlbSource) => ({
      ...source,
      bundle: { ...source.bundle, version: 2 },
    }),
  }
})

const hash = 'a'.repeat(64)
const bundle: AssetBundle = {
  schemaVersion: 1,
  id: 'car',
  version: 2,
  entry: 'car.glb',
  files: [
    { path: 'car.glb', role: 'model', bytes: 100, sha256: hash },
    { path: 'texture-001-srgb.ktx2', role: 'texture', bytes: 40, sha256: hash },
    { path: 'trace/texture-001-srgb.png', role: 'texture', bytes: 2, sha256: hash },
  ],
  budget: { maxBytes: 1000, maxTriangles: 100 },
  provenance: { author: 'test', source: 'test', license: 'test', redistribution: 'test' },
}
describe('explicit demo resource plan', () => {
  it('prepares the portable branch without adding an alternative or touching source records', () => {
    const before = JSON.stringify(bundle)
    expect(preparationFiles(bundle, '/models/car/')).toEqual(
      bundle.files.map((file) => ({
        url: '/models/car/' + file.path,
        bytes: file.bytes,
        sha256: file.sha256,
      })),
    )
    expect(JSON.stringify(bundle)).toBe(before)
  })
  it('substitutes exactly the requested texture branch while preserving trace files and geometry', () => {
    const result = preparationFiles(bundle, '/models/car/', (file) =>
      file.path.endsWith('.ktx2')
        ? { path: 'native-bc7/' + file.path, bytes: 30, sha256: 'b'.repeat(64) }
        : undefined,
    )
    expect(result).toHaveLength(3)
    expect(result[0]).toEqual({ url: '/models/car/car.glb', bytes: 100, sha256: hash })
    expect(result[1]).toEqual({
      url: '/models/car/native-bc7/texture-001-srgb.ktx2',
      bytes: 30,
      sha256: 'b'.repeat(64),
    })
    expect(result[2]?.url).toBe('/models/car/trace/texture-001-srgb.png')
    expect(result.reduce((sum, file) => sum + file.bytes, 0)).toBe(132)
  })
})

const product = JSON.parse(
  readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
) as WorkbenchProduct

function waitForAbort(signal: AbortSignal): Promise<undefined> {
  signal.throwIfAborted()
  return new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
}

function controlledResidency(limit = 1000) {
  const residency = byteResidency(limit)
  const releases: ReturnType<typeof vi.fn<() => void>>[] = []
  let peak = 0
  vi.spyOn(verifiedByteResidency, 'reserve').mockImplementation(async (bytes, signal) => {
    const free = await residency.reserve(bytes, signal)
    peak = Math.max(peak, residency.bytes)
    const release = vi.fn(free)
    releases.push(release)
    return release
  })
  return { residency, releases, peak: () => peak }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('navigator', {})
  vi.mocked(readBundleManifest).mockResolvedValue({
    bundle: structuredClone(bundle),
    base: '/models/car/',
  })
  vi.mocked(readPreparedAsset).mockResolvedValue(undefined)
  vi.mocked(putPreparedAsset).mockResolvedValue(undefined)
  vi.mocked(fetchBundleBytes).mockImplementation(
    async (_url, _signal, bytes) => new ArrayBuffer(bytes),
  )
  vi.mocked(nativeCarTextureCache).mockReturnValue(undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('explicit car resource preparation flow', () => {
  it('reads existing verified entries without downloading or rewriting them', async () => {
    const budget = controlledResidency()
    vi.mocked(readPreparedAsset).mockImplementation(async (ref) => new ArrayBuffer(ref.maxBytes))
    const report = vi.fn()
    const result = await prepareCarResources(product, new AbortController().signal, report)
    expect(result).toEqual({
      completed: 3,
      total: 3,
      bytes: 142,
      totalBytes: 142,
      cachedBytes: 142,
      format: 'portable-ktx2',
    })
    expect(fetchBundleBytes).not.toHaveBeenCalled()
    expect(putPreparedAsset).not.toHaveBeenCalled()
    expect(readPreparedAsset).toHaveBeenCalledTimes(3)
    expect(report.mock.calls.map(([progress]) => progress.completed)).toEqual([0, 1, 2, 3])
    expect(budget.residency.bytes).toBe(0)
    budget.releases.forEach((release) => expect(release).toHaveBeenCalledTimes(1))
  })

  it('writes only missing entries and reports cached bytes separately', async () => {
    const budget = controlledResidency()
    vi.mocked(readPreparedAsset).mockImplementation(async (ref) =>
      ref.url.endsWith('car.glb') ? new ArrayBuffer(ref.maxBytes) : undefined,
    )
    const result = await prepareCarResources(product, new AbortController().signal, vi.fn())
    expect(result.cachedBytes).toBe(100)
    expect(result.bytes).toBe(142)
    expect(fetchBundleBytes).toHaveBeenCalledTimes(2)
    expect(putPreparedAsset).toHaveBeenCalledTimes(2)
    expect(
      vi
        .mocked(putPreparedAsset)
        .mock.calls.map(([ref]) => ref.url)
        .sort(),
    ).toEqual(['/models/car/texture-001-srgb.ktx2', '/models/car/trace/texture-001-srgb.png'])
    for (const [ref, data, signal] of vi.mocked(putPreparedAsset).mock.calls) {
      expect(data.byteLength).toBe(ref.bytes)
      expect(signal.aborted).toBe(false)
    }
    expect(budget.residency.bytes).toBe(0)
  })

  it('prepares only the native texture branch when BC7 is available', async () => {
    controlledResidency()
    const requestAdapter = vi.fn(async () => ({ features: new Set(['texture-compression-bc']) }))
    vi.stubGlobal('navigator', { gpu: { requestAdapter } })
    vi.mocked(nativeCarTextureCache).mockReturnValue((file) =>
      file.path.endsWith('.ktx2')
        ? { path: 'native-bc7/selected.ktx2', bytes: 30, sha256: 'b'.repeat(64) }
        : undefined,
    )
    const result = await prepareCarResources(product, new AbortController().signal, vi.fn())
    expect(requestAdapter).toHaveBeenCalledWith({ powerPreference: 'high-performance' })
    expect(result.format).toBe('native-bc7')
    expect(result.totalBytes).toBe(132)
    expect(vi.mocked(fetchBundleBytes).mock.calls.map(([url]) => url)).toEqual([
      '/models/car/car.glb',
      '/models/car/native-bc7/selected.ktx2',
      '/models/car/trace/texture-001-srgb.png',
    ])
    expect(putPreparedAsset).toHaveBeenCalledWith(
      { url: '/models/car/native-bc7/selected.ktx2', bytes: 30, sha256: 'b'.repeat(64) },
      expect.any(ArrayBuffer),
      expect.any(AbortSignal),
    )
  })

  it('falls back to portable textures when adapter capabilities are unavailable', async () => {
    controlledResidency()
    vi.stubGlobal('navigator', { gpu: { requestAdapter: vi.fn(async () => null) } })
    const result = await prepareCarResources(product, new AbortController().signal, vi.fn())
    expect(result.format).toBe('portable-ktx2')
    expect(nativeCarTextureCache).not.toHaveBeenCalled()
  })

  it.each(['SHA-256 validation failed', 'Cache write failed'])(
    'aborts sibling work and releases every reservation when %s',
    async (message) => {
      const budget = controlledResidency()
      const signals: AbortSignal[] = []
      vi.mocked(readPreparedAsset).mockImplementation(async (ref, signal) => {
        signals.push(signal)
        return ref.url.endsWith('car.glb') ? undefined : waitForAbort(signal)
      })
      const failure = new Error(message)
      vi.mocked(putPreparedAsset).mockRejectedValue(failure)
      const report = vi.fn()
      await expect(prepareCarResources(product, new AbortController().signal, report)).rejects.toBe(
        failure,
      )
      await vi.waitFor(() => expect(budget.residency.bytes).toBe(0))
      expect(signals).toHaveLength(3)
      expect(signals.every((signal) => signal.aborted)).toBe(true)
      expect(budget.releases).toHaveLength(3)
      budget.releases.forEach((release) => expect(release).toHaveBeenCalledTimes(1))
      expect(report.mock.calls.map(([progress]) => progress.completed)).toEqual([0])
      expect(putPreparedAsset).toHaveBeenCalledTimes(1)
    },
  )

  it('releases each completed file so a package larger than the resident budget cannot self-deadlock', async () => {
    const budget = controlledResidency(100)
    const result = await prepareCarResources(product, new AbortController().signal, vi.fn())
    expect(result.completed).toBe(3)
    expect(result.totalBytes).toBeGreaterThan(100)
    expect(budget.peak()).toBeLessThanOrEqual(100)
    expect(budget.residency.bytes).toBe(0)
    expect(budget.releases).toHaveLength(3)
    budget.releases.forEach((release) => expect(release).toHaveBeenCalledTimes(1))
  })

  it('limits overlapping work to three downloads', async () => {
    controlledResidency()
    const many: AssetBundle = {
      ...bundle,
      files: Array.from({ length: 8 }, (_, index) => ({
        path: index === 0 ? 'car.glb' : `texture-${index}.ktx2`,
        role: index === 0 ? 'model' : 'texture',
        bytes: 1,
        sha256: hash,
      })),
    }
    vi.mocked(readBundleManifest).mockResolvedValue({ bundle: many, base: '/models/car/' })
    const finish: (() => void)[] = []
    let active = 0,
      maximum = 0
    vi.mocked(fetchBundleBytes).mockImplementation(async () => {
      active++
      maximum = Math.max(maximum, active)
      await new Promise<void>((resolve) => finish.push(resolve))
      active--
      return new ArrayBuffer(1)
    })
    const preparing = prepareCarResources(product, new AbortController().signal, vi.fn())
    for (const count of [3, 3, 2]) {
      await vi.waitFor(() => expect(finish).toHaveLength(count))
      finish.splice(0).forEach((resolve) => resolve())
    }
    expect((await preparing).completed).toBe(8)
    expect(maximum).toBe(3)
    expect(active).toBe(0)
  })

  it('stops pending reads on external cancellation without reporting completion', async () => {
    const budget = controlledResidency()
    vi.mocked(readPreparedAsset).mockImplementation(async (_ref, signal) => waitForAbort(signal))
    const abort = new AbortController()
    const report = vi.fn()
    const preparing = prepareCarResources(product, abort.signal, report)
    const rejection = expect(preparing).rejects.toThrow('selection changed')
    await vi.waitFor(() => expect(readPreparedAsset).toHaveBeenCalledTimes(3))
    abort.abort(new Error('selection changed'))
    await rejection
    await vi.waitFor(() => expect(budget.residency.bytes).toBe(0))
    expect(report.mock.calls.map(([progress]) => progress.completed)).toEqual([0])
    expect(fetchBundleBytes).not.toHaveBeenCalled()
    expect(putPreparedAsset).not.toHaveBeenCalled()
    budget.releases.forEach((release) => expect(release).toHaveBeenCalledTimes(1))
  })

  it('does not count a cache write that settles after cancellation as a successful file', async () => {
    const budget = controlledResidency()
    vi.mocked(readBundleManifest).mockResolvedValue({
      bundle: { ...bundle, files: [bundle.files[0]!] },
      base: '/models/car/',
    })
    const abort = new AbortController()
    vi.mocked(putPreparedAsset).mockImplementation(async () => abort.abort(new Error('cancelled')))
    const report = vi.fn()
    await expect(prepareCarResources(product, abort.signal, report)).rejects.toThrow('cancelled')
    expect(putPreparedAsset).toHaveBeenCalledTimes(1)
    expect(report.mock.calls.map(([progress]) => progress.completed)).toEqual([0])
    expect(budget.residency.bytes).toBe(0)
    expect(budget.releases[0]).toHaveBeenCalledTimes(1)
  })

  it('rejects already-cancelled preparation before reserving or reading any files', async () => {
    const budget = controlledResidency()
    const abort = new AbortController()
    abort.abort(new Error('cancelled before prepare'))
    const report = vi.fn()
    await expect(prepareCarResources(product, abort.signal, report)).rejects.toThrow('cancelled')
    expect(budget.releases).toHaveLength(0)
    expect(readPreparedAsset).not.toHaveBeenCalled()
    expect(putPreparedAsset).not.toHaveBeenCalled()
    expect(report).not.toHaveBeenCalled()
  })

  it.each(['custom-glb', 'procedural'] as const)(
    'does not prefetch an unsupported %s source',
    async (kind) => {
      const custom = structuredClone(product)
      if (kind === 'custom-glb' && custom.presentation.source.kind === 'glb')
        custom.presentation.source.bundle.sha256 = 'c'.repeat(64)
      else custom.presentation.source = { kind: 'procedural', key: 'car' }
      const requestAdapter = vi.fn()
      vi.stubGlobal('navigator', { gpu: { requestAdapter } })
      await expect(
        prepareCarResources(custom, new AbortController().signal, vi.fn()),
      ).rejects.toThrow('只支持已核验')
      expect(readBundleManifest).not.toHaveBeenCalled()
      expect(requestAdapter).not.toHaveBeenCalled()
      expect(readPreparedAsset).not.toHaveBeenCalled()
      expect(fetchBundleBytes).not.toHaveBeenCalled()
      expect(putPreparedAsset).not.toHaveBeenCalled()
    },
  )
})
