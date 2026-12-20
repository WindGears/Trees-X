import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { json, csv, sha256 } from './evidence-files.mjs'

const dir = 'artifacts/graduation/acceptance'
const products = [
  ['typewriter-study', '机械打字机', ['explore-layout']],
  ['piano-cfx', '三角钢琴', ['sound-path']],
  ['reventon', 'Reventón', ['open-doors', 'explore-parts']],
]
const sources = []
async function read(file) {
  const path = dir + '/' + file + '.json'
  const data = await json(path)
  assert.equal(data.passed, true, file)
  sources.push({ file: file + '.json', sha256: await sha256(path) })
  return data
}
const median = (values) => {
  assert.ok(values.length && values.every(Number.isFinite))
  const sorted = [...values].sort((a, b) => a - b)
  return (sorted[Math.floor(values.length / 2)] + sorted[Math.ceil(values.length / 2) - 1]) / 2
}
const mib = (n) => n / 1048576
const summary = { sources, renderers: [], admin: [] }
const allPerformance = [
  [
    '后端',
    '展品',
    '五次冷加载中位数 ms',
    '最小值 ms',
    '最大值 ms',
    '持续交互秒数',
    '鼠标移动次数',
    '渲染活动中位数 Hz',
    '回调间隔 P95 中位数 ms',
    '交互峰值 JS 堆 MiB',
    '交互峰值纹理数',
    '交互峰值几何数',
    '引擎记录的峰值资源量 MiB',
  ],
]
const channels = [
  [
    '后端',
    '展品',
    '动作',
    '节点数',
    '单向样本数',
    '双向位置差',
    '双向姿态差',
    '双向其他属性差',
    '往复次数',
    '端点总检查数',
    '端点位置差',
    '端点姿态差',
    '端点其他属性差',
  ],
]
for (const backend of ['webgpu', 'webgl']) {
  const name = backend === 'webgpu' ? 'WebGPU' : 'WebGL2'
  const timing = await read(backend + '-performance/report')
  const motion = await read(backend + '-thesis/thesis-acceptance-report')
  const actions = await read(backend + '-input/report')
  assert.ok(
    !timing.smoke && timing.backend === name && motion.backend === name && actions.backend === name,
  )
  assert.ok(timing.edge === motion.edge && timing.edge === actions.edge)
  assert.equal(motion.check5CrossProduct.length, 4)
  assert.equal(timing.cold.length, 15)
  assert.equal(timing.interaction.length, 9)
  const renderer = {
    name,
    edge: timing.edge,
    host: timing.host,
    adapter: timing.cold[0].adapter,
    products: [],
    switchMs: motion.check5CrossProduct.map((p) => p.readyMs),
  }
  for (const [slug, title, ids] of products) {
    const loads = timing.cold.filter((row) => row.slug === slug)
    const cold = loads.map((row) => row.ms)
    const points = timing.interaction.filter((row) => row.slug === slug)
    const snapshots = points.flatMap((p) => p.memory)
    assert.ok(
      loads.length === 5 &&
        loads.every((row) => row.actual === backend && row.ms > 0 && row.models.length > 0),
    )
    assert.ok(
      points.length === 3 &&
        points.every((row) => row.duration >= 30000 && row.renderIntervals > 0),
    )
    const peak = (field) => Math.max(...snapshots.map((s) => s.three[field] ?? 0))
    const stats = {
      medianMs: median(cold),
      minMs: Math.min(...cold),
      maxMs: Math.max(...cold),
      interactionSeconds: points.reduce((n, p) => n + p.duration / 1000, 0),
      moves: points.reduce((n, p) => n + p.moves, 0),
      activeHz: median(points.map((p) => p.activeHz)),
      p95ms: median(points.map((p) => p.p95Ms)),
      heapMiB: mib(Math.max(...snapshots.map((s) => s.heap))),
      textures: peak('textures'),
      geometries: peak('geometries'),
      engineMiB: peak('total') ? mib(peak('total')) : null,
    }
    assert.ok(stats.heapMiB > 0)
    allPerformance.push([name, title, ...Object.values(stats)])
    const part = actions.products.find((row) => row.slug === slug)
    const s = motion.exhibits[slug]
    assert.ok(part.pick.id && part.selected.live.same)
    assert.ok(s.check4DragTakeover.resumeObserved)
    const projection = s.check3CalloutProjection
    assert.ok(
      projection.totalSamples > 0 && !projection.labelOverlapCount && !projection.hudCollisionCount,
    )
    const details = []
    for (const id of ids) {
      const sweep = s.check1Reversibility.find((r) => r.channelId === id)
      const cycle = s.check2FiftyCycles.find((r) => r.channelId === id)
      const control = part.actions.find((r) => r.id === id)
      assert.ok(sweep.samples === 101 && cycle.cycles === 50 && cycle.comparedEnds === 100)
      assert.ok(sweep.nodeCount > 0 && sweep.nodeCount === cycle.nodeCount)
      assert.ok(control.home.progress === 0 && control.backwards.playing && control.held.paused)
      details.push({ id, nodes: sweep.nodeCount, sweep, cycle })
      channels.push([
        name,
        title,
        id,
        sweep.nodeCount,
        sweep.samples,
        sweep.maxPosDelta,
        sweep.maxQuatDelta,
        sweep.maxExtraDelta,
        cycle.cycles,
        cycle.comparedEnds,
        cycle.maxPosDrift,
        cycle.maxQuatDrift,
        cycle.maxExtraDrift,
      ])
    }
    renderer.products.push({
      slug,
      title,
      cold,
      stats,
      details,
      hit: part.pick,
      marks: projection.totalSamples,
      maxErrorPx: projection.maxAnchorErrorPx,
    })
  }
  summary.renderers.push(renderer)
}
const admin = await read('admin-capture/report')
const recovery = await read('recovery/report')
assert.equal(recovery.events.length, 5)
summary.recovery = recovery.events.map(({ phase, cameraDelta, poseDelta }) => ({
  phase,
  cameraDelta,
  poseDelta,
}))
for (const [slug, title] of products) {
  const row = admin.products.find((r) => r.slug === slug)
  assert.ok(admin.restored.includes(slug) && row.checks.length >= 3)
  assert.ok(
    row.captureMatrixDelta < 0.0002 &&
      row.capturePositionDelta < 0.0002 &&
      row.actionPixelChange > 0.002,
  )
  summary.admin.push({
    slug,
    title,
    name: row.inspectedPart.name,
    captureDelta: row.captureMatrixDelta,
    positionDelta: row.capturePositionDelta,
    releaseDelta: row.releaseToClickDelta,
    changed: row.actionPixelChange,
  })
}
await csv(dir + '/timing.csv', allPerformance)
await csv(dir + '/motions.csv', channels)
await writeFile(dir + '/summary.json', JSON.stringify(summary, null, 2) + '\n')
console.log(
  'Verified',
  sources.length,
  'reports,',
  channels.length - 1,
  'channel tests and',
  allPerformance.length - 1,
  'benchmark groups',
)
