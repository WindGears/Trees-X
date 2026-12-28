import { createSampleAdapter, type SceneAdapter } from './adapter'
import type { LoadPhase } from './assetBundle'
import { openAssetSession, openLegacyAssetSession, useStreamingAssets } from './assetSession'
import type { WorkbenchProduct } from './types'
import { isWebGpuRenderer, type WorkbenchRenderer } from './rendering/rendererTypes'
import { createProductEnvironment, type OwnedEnvironment } from './rendering/environment'
import { typewriterCandidate } from './typewriterCandidate'
import { isAuditedReventonSource, reventonCandidate, webglCarSearch } from './reventonCandidate'
import {
  productRenderSearch,
  r18PerformanceEnabled,
  showcaseBayKind,
  showcaseRequested,
} from './rendering/showcase'
import { nativeCarTextureCache } from './reventonPackedCache'

export async function loadAdapter(
  product: WorkbenchProduct,
  renderer: WorkbenchRenderer,
  signal: AbortSignal,
  phase: (p: LoadPhase) => void,
  renderSearch?: string,
): Promise<SceneAdapter> {
  signal.throwIfAborted()
  if (product.presentation.source.kind === 'procedural') {
    phase('parse')
    return createSampleAdapter(product)
  }
  const requested = renderSearch ?? productRenderSearch(product.presentation.source)
  const search = isWebGpuRenderer(renderer)
    ? requested
    : webglCarSearch(product.presentation.source, requested)
  const source = reventonCandidate(typewriterCandidate(product.presentation.source, search), search)
  const exhibit =
    isWebGpuRenderer(renderer) && showcaseRequested(search) ? showcaseBayKind(source) : undefined
  const optimizedCar =
    isWebGpuRenderer(renderer) &&
    source.bundle.version === 2 &&
    isAuditedReventonSource(source) &&
    r18PerformanceEnabled(search)
  const cached =
    optimizedCar &&
    renderer.hasFeature('texture-compression-bc') &&
    !renderer.hasFeature('texture-compression-astc')
      ? nativeCarTextureCache(source.bundle.sha256)
      : undefined
  const streaming = useStreamingAssets(source, search)
  const session = streaming
    ? await openAssetSession(source.bundle, signal, phase, cached)
    : await openLegacyAssetSession(source.bundle, signal, phase)
  const { bundle, signal: sessionSignal } = session
  let decoded: Awaited<ReturnType<(typeof import('./glbLoader'))['decodeGlb']>> | undefined
  let adapter: SceneAdapter | undefined, environment: OwnedEnvironment | undefined
  let traceTextures: { dispose(): void } | undefined
  let prepareIndirect: SceneAdapter['prepareIndirect']
  let retainSession = false
  try {
    phase('parse')
    const [{ decodeGlb }, { bindGlb }] = await Promise.all([
      import('./glbLoader'),
      import('./glbAdapter'),
    ])
    signal.throwIfAborted()
    const cores = globalThis.navigator?.hardwareConcurrency ?? 0
    const fastCarDecode =
      showcaseRequested(search) &&
      isAuditedReventonSource(source) &&
      bundle.version === 2 &&
      cores >= 8
    const workers = optimizedCar && cores >= 12 ? 6 : fastCarDecode ? 4 : 2
    const nativeBc7 =
      streaming && Boolean(cached) && new URLSearchParams(search).get('r18Zstd') !== 'reference'
    decoded = await decodeGlb(bundle, session, renderer, sessionSignal, workers, nativeBc7)
    if (
      source.adapter === 'reventon-v1' &&
      isWebGpuRenderer(renderer) &&
      new URLSearchParams(search).get('indirectLighting') === 'ddgi'
    ) {
      const { planCompressedTraceTextures } =
        await import('./rendering/realtime/ddgi/compressedTraceTextures')
      const read = planCompressedTraceTextures(decoded.root)
      const prepare = async () => {
        const owner = await read(session, sessionSignal)
        if (sessionSignal.aborted) {
          owner.dispose()
          sessionSignal.throwIfAborted()
        }
        traceTextures = owner
      }
      if (showcaseRequested(search)) {
        let pending: Promise<void> | undefined
        prepareIndirect = () => (pending ??= prepare().finally(session.dispose))
      } else {
        try {
          await prepare()
        } catch (cause) {
          sessionSignal.throwIfAborted()
          // The DDGI proxy reports the fallback instead of silently dropping maps.
          decoded.root.userData.ddgiTextureError =
            cause instanceof Error ? cause.message : String(cause)
        }
      }
    }
    phase('materials')
    if (source.adapter === 'typewriter-v1') {
      const program = product.presentation.actions.find((a) => a.motion?.program)?.motion?.program
      if (!program || !bundle.files.some((f) => f.path === program.file && f.role === 'motion'))
        throw new Error('打字机缺少登记的部件动作资源')
      const data = await session.read(program.file)
      let motion: unknown
      try {
        motion = JSON.parse(new TextDecoder().decode(data)) as unknown
      } finally {
        session.release(program.file)
      }
      const { bindTypewriter } = await import('./typewriterAdapter')
      const studio = isWebGpuRenderer(renderer)
        ? (await import('./rendering/studio')).createWorkbenchStudio
        : undefined
      signal.throwIfAborted()
      adapter = bindTypewriter(
        product,
        source,
        decoded.root,
        motion,
        decoded.dispose,
        studio,
        showcaseRequested(search),
      )
    } else if (source.adapter === 'piano-v1') {
      const program = product.presentation.actions.find(
        (a) => a.motion?.program?.type === 'piano-sound-path-v1',
      )?.motion?.program
      if (!program || !bundle.files.some((f) => f.path === program.file && f.role === 'motion'))
        throw new Error('钢琴缺少登记的结构动作资源')
      const data = await session.read(program.file)
      let motion: unknown
      try {
        motion = JSON.parse(new TextDecoder().decode(data)) as unknown
      } finally {
        session.release(program.file)
      }
      const { bindPiano } = await import('./pianoAdapter')
      signal.throwIfAborted()
      adapter = bindPiano(
        product,
        source,
        decoded.root,
        decoded.animations,
        motion,
        decoded.dispose,
      )
    } else if (source.adapter === 'reventon-v1') {
      const { bindReventon } = await import('./reventonAdapter')
      const gpu = isWebGpuRenderer(renderer)
        ? (await import('./rendering/reventon')).reventonGpuDependencies
        : undefined
      signal.throwIfAborted()
      adapter = bindReventon(
        product,
        source,
        decoded.root,
        decoded.dispose,
        gpu,
        showcaseRequested(search) ? search : undefined,
      )
    } else adapter = bindGlb(product, source, decoded.root, decoded.dispose)
    if (exhibit) {
      const { withShowcaseBay } = await import('./rendering/showcaseBay')
      signal.throwIfAborted()
      adapter = withShowcaseBay(adapter, exhibit, product.presentation.stage?.groundY ?? 0)
    }
    if (
      !adapter.root.userData.triangles ||
      adapter.root.userData.triangles > bundle.budget.maxTriangles ||
      (adapter.root.userData.sourceTriangles ?? 0) > bundle.budget.maxTriangles
    )
      throw new Error('模型几何超出该资源包登记的预算')
    const envFile = product.presentation.stage?.environmentFile
    if (envFile) {
      if (
        !bundle.files.some((f) => f.path === envFile && f.role === 'environment') ||
        !/\.(hdr|exr)$/.test(envFile)
      )
        throw new Error('商品光照资源未正确登记')
      signal.throwIfAborted()
      const envBytes = await session.read(envFile)
      try {
        environment = await createProductEnvironment(
          renderer,
          source.adapter,
          product.presentation.stage?.groundY,
          envFile,
          envBytes,
          sessionSignal,
        )
      } finally {
        session.release(envFile)
      }
    } else
      environment = await createProductEnvironment(
        renderer,
        source.adapter,
        product.presentation.stage?.groundY,
        undefined,
        undefined,
        signal,
      )
    signal.throwIfAborted()
    const current = adapter
    current.root.userData.bundleVersion = bundle.version
    current.root.userData.bundleSha256 = source.bundle.sha256
    let disposed = false
    retainSession = Boolean(prepareIndirect)
    return {
      ...current,
      environment: environment?.texture,
      traceBackground: environment?.background,
      prepareIndirect,
      dispose() {
        if (disposed) return
        disposed = true
        if (retainSession) session.dispose()
        traceTextures?.dispose()
        current.dispose()
        environment?.dispose()
      },
    }
  } catch (error) {
    traceTextures?.dispose()
    if (adapter) adapter.dispose()
    else decoded?.dispose()
    environment?.dispose()
    throw error
  } finally {
    if (!retainSession) session.dispose()
  }
}
