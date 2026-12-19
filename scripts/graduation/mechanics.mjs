/* global structuredClone, URL */
// Run from the repository root. This does not open any database or import
// the migration HTML. --write changes only the shipped Chinese copy.
import assert from 'node:assert/strict'
import { open, readFile, writeFile } from 'node:fs/promises'
import { PropertyBinding } from 'three'
import { jsonText } from '../asset-package.mjs'
import { csv, json, sha256 } from './evidence-files.mjs'
import { loadTS } from './stroke-geometry.mjs'
import { typewriterCopy } from './typewriter-notes.mjs'
import { pianoCopy } from './piano-notes.mjs'
import { carCopy, applyCarNotes } from './reventon-notes.mjs'

const write = process.argv.includes('--write')
assert.ok(
  process.argv.slice(2).every((x) => x === '--write'),
  'Expected only --write or no arguments',
)
const archive = 'artifacts/graduation/mechanics'
const { assemblyLayers, assemblyWindow } = await loadTS('reventonLayers')
const { reventonBindingInventory } = await loadTS('reventonGeometryMap')
const { resolveTypewriterKey } = await loadTS('typewriterKeyboard')
const binding = reventonBindingInventory()
const links = await json('src/lib/workbench/typewriterStrokes.json')
const inputCodes = [
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'Digit0',
  'Minus',
  'Equal',
  'BracketLeft',
  'Semicolon',
  'Quote',
  'Comma',
  'Period',
  'Slash',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter) => 'Key' + letter),
  'Space',
  'Tab',
  'CapsLock',
  'Backspace',
  'Backquote',
  'ShiftLeft',
  'ShiftRight',
]
const byChannel = new Map(inputCodes.map((code) => [resolveTypewriterKey(code)?.channel, code]))
assert.equal(byChannel.size, 51)
assert.ok(!byChannel.has(undefined))
const docs = await readFile('docs/graduation/references.md', 'utf8')
const references = {}
for (const line of docs.split('\n')) {
  const code = /^\|\s*([TPC]\d+)\s*\|/.exec(line)?.[1]
  if (!code) continue
  references[code] = Array.from(
    line.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g),
    ([, name, url]) => ({ name, url }),
  )
  assert.ok(references[code].length, code)
}
assert.equal(Object.keys(references).length, 13)

// Read just the JSON chunk, never the car's embedded resources.
async function glbNodes(file) {
  const f = await open(file)
  try {
    const hd = Buffer.alloc(20)
    assert.equal((await f.read(hd)).bytesRead, 20)
    assert.equal(hd.toString('ascii', 0, 4), 'glTF')
    assert.equal(hd.readUInt32LE(4), 2)
    assert.equal(hd.toString('ascii', 16, 20), 'JSON')
    const size = hd.readUInt32LE(12)
    assert.ok(size > 0 && size <= 64 * 1024 * 1024)
    const chunk = Buffer.alloc(size)
    assert.equal((await f.read(chunk)).bytesRead, size)
    const glb = JSON.parse(chunk.toString())
    return new Set(
      [glb.scenes[glb.scene ?? 0], ...glb.nodes]
        .filter((n) => n.name)
        .map((n) => PropertyBinding.sanitizeNodeName(n.name)),
    )
  } finally {
    await f.close()
  }
}

const typeGuide = {
  whole: '从前方找到键盘边框与主壳罩，再沿字杆的扇形排列看向色带和后方的压纸滚筒。',
  input:
    '点击「击发 A 键」或在键盘上试打。观察键帽下沉、下方杆件摆动和字杆抬起。试打缩短了行程，色带与滑架保持原位。',
  layers:
    '分层后再试打，沿同一键位对照键帽、杆件和字杆。实机还通过连接件传力，这里用同一按键同步驱动三个节点。',
  flat: '572 个部件按组平铺，试打动作收回。可以搜索主壳罩、键盘边框或字杆，比较轮廓和开孔。',
}
const pianoGuide = [
  '沿琴壳弧线找到主琴盖，再从演奏者一侧观察键盘和踏板架。八个阶段展示结构位置与传声路径。',
  '剖开琴体，对照键杆、击弦机构和弦列的上下位置。剖面用于观察内部层次。',
  '从键面向后找出长键杆。实琴按下键面时，键杆另一端抬起。这里把键盘整组移出，便于比较黑白键。',
  '观察联动器和毡槌的相对位置。实琴的弦槌自下向上击弦后回落，画面中的整排移出用于展示机芯结构。',
  '沿铸铁板的横梁和开孔观察弦线走向。铁板承受琴弦张力，弦列按区段展示，未逐弦标定音高。',
  '在音板上方找到长弦桥和低音弦桥。实琴的振动经弦桥传给音板，音板再带动空气振动。这里展示连接位置。',
  '对照上方的制音器和下方的踏板架。实琴踩下右踏板可使制音器离弦，画面按组移开，未逐件模拟踏板传动。',
  '823 个建模单元平铺对照。其中有按段合并的机构和用途待核实的轮廓，数量按模型节点统计。',
]
const chapter = {
  action: 3,
  keyboard: 2,
  plate: 4,
  strings: 4,
  bridges: 5,
  soundboard: 5,
  damper: 6,
  pedals: 6,
  lids: 1,
  case: 1,
  support: 1,
  unknown: 7,
}
const roles = { keys: '键帽下沉', levers: '杆件摆动', typebars: '字杆抬起' }
const exhibits = [
  ['打字机', 'typewriter-kimi-v1', 'bundles/kimi-typewriter/v1/model', 572],
  ['三角钢琴', 'piano-kimi-v1', 'bundles/kimi-piano/v1/model', 823],
  ['汽车', 'reventon-workbench-v1', 'reventon/reventon', 40],
]
const names = [
  '展品',
  '资料',
  '总成',
  '节点',
  '部件名',
  '部件说明',
  '交互动作',
  '核实范围',
  '源节点或索引',
  '关联节点及分层',
  '入口编号',
]
const rows = [],
  edits = [],
  strokes = [
    [
      '键位',
      '输入代码',
      '键帽',
      '杆件',
      '字杆',
      '杆件配对',
      '杆件局部支点',
      '杆件整机弧度',
      '杆件分层弧度',
      '字杆局部支点',
      '字杆整机弧度',
      '字杆分层弧度',
    ],
  ]
const layerRows = [
  ['总成', '节点', '层名', '层编号', '动作', '分层开始', '分层结束', '网格匹配规则'],
]
const join = (xs) => xs.join(' · ')
const summary = []
for (const [model, template, file, count] of exhibits) {
  const path = 'server/src/main/resources/presentations/' + template + '.json'
  const item = await json(path)
  const p = item.presentation
  const before = structuredClone(p)
  const { manifest, sha256: hash } = p.source.bundle
  assert.equal(await sha256('public' + manifest), hash)
  const nodes = await glbNodes('public/models/' + file + '.glb')
  const rig = file.startsWith('bundles/')
    ? await json('public/models/' + file.replace(/model$/, 'rig.json'))
    : null
  const parts = rig?.parts
  const counts = new Map()
  const channels = new Set(p.actions.map((a) => a.id))
  assert.equal(p.hotspots.length, count)
  if (rig) assert.equal(parts.length, count)
  if (model === '汽车') {
    applyCarNotes(p)
    for (const name of Object.keys(binding.triangles)) assert.ok(nodes.has(name), name)
  } else if (model === '三角钢琴') {
    const members = parts.flatMap((part) => [...part.section, ...part.flat])
    assert.equal(members.length, 5548)
    assert.equal(new Set(members).size, members.length)
    assert.deepEqual(new Set(members), new Set(rig.surfaces.map((s) => s.node)))
    for (const name of members) assert.ok(nodes.has(name), name)
    assert.equal(parts.filter((q) => q.layer === 'unknown').length, 489)
    assert.equal(parts.filter((q) => q.name.startsWith('Key wooden lever')).length, 88)
    for (const [index, note] of pianoGuide.entries()) {
      const step = p.guide[index]
      assert.equal(step.id, 'chapter-' + index)
      assert.equal(step.progress.actionId, 'sound-path')
      assert.ok(Math.abs(step.progress.value - index / 7) < 1e-9)
      step.description = note
    }
  } else {
    for (const [id, description] of Object.entries(typeGuide))
      p.guide.find((g) => g.id === id).description = description
    assert.equal(links.length, 44)
    assert.equal(new Set(links.flatMap((r) => [r.key, r.bar.id, r.lever.id])).size, 132)
    for (const [i, row] of links.entries()) {
      const { key, lever, bar, index } = row
      assert.equal(index, i)
      const k = parts[key],
        l = parts[lever.id],
        b = parts[bar.id]
      assert.deepEqual([k.group, l.group, b.group], ['keys', 'levers', 'typebars'])
      assert.equal(k.index, i)
      assert.equal(b.index, i)
      const symbol = b.name.split(' · ').at(-1)
      assert.equal(k.name.split(' · ').at(-1), symbol)
      assert.equal(l.index, [0, 5, 40].includes(i) ? -1 : i)
      const code = byChannel.get('__strike_idx_' + i)
      assert.ok(code)
      strokes.push([
        symbol,
        code,
        k.node,
        l.node,
        b.node,
        l.index < 0 ? '邻近配对待核实' : '原编号',
        lever.pivot.join(' '),
        lever.radians,
        lever.layered,
        bar.pivot.join(' '),
        bar.radians,
        bar.layered,
      ])
    }
  }
  let layerCount = 0
  for (const [i, h] of p.hotspots.entries()) {
    let note, action, sources, related
    const part = parts?.[i]
    if (rig) {
      assert.equal(part.node, h.node)
      assert.equal(h.node, h.id)
      assert.ok(nodes.has(h.node), h.node)
    }
    if (model === '打字机') {
      assert.equal(part.id, i)
      assert.ok(channels.has('explore-layout'))
      note = typewriterCopy(part, links, parts)
      sources = part.code + ' / ' + part.family
      related = '分层 0.6 / 平铺 1'
      const row = links.find((r) => [r.key, r.bar.id, r.lever.id].includes(i))
      action = 'explore-layout · 分层与平铺'
      if (row) {
        related = [row.key, row.lever.id, row.bar.id].map((id) => parts[id].node).join(' → ')
        const extra = p.actions.find(
          (a) => a.behavior?.type === 'typewriter-strike' && a.behavior.index === row.index,
        )?.id
        action = join(
          [
            byChannel.get('__strike_idx_' + row.index),
            extra,
            roles[part.group],
            'explore-layout',
          ].filter(Boolean),
        )
      } else if (part.group === 'keys') {
        const code = byChannel.get('__strike_node_' + part.node)
        assert.ok(code, h.id)
        action = code + ' · 仅下沉 / explore-layout'
      }
    } else if (model === '三角钢琴') {
      const key = part.layer + ' / ' + part.name.split(' · ')[0]
      const ordinal = (counts.get(key) ?? 0) + 1
      counts.set(key, ordinal)
      note = pianoCopy(part, h, ordinal)
      sources = part.id
      related = join([...part.section, ...part.flat])
      const step = p.guide[chapter[part.layer]]
      action = 'sound-path · 建议观察 ' + step.id + ' ' + step.title
    } else {
      note = carCopy(h)
      const parents = binding.parts[h.node]
      if (parents) for (const src of parents) assert.ok(nodes.has(src), src)
      else assert.ok(nodes.has(h.node), h.node)
      sources = parents ? join(parents) : h.node
      action = h.id === 'body' ? '整车参照与取景' : 'explore-parts · 结构展开'
      const layers = assemblyLayers(h.node)
      related = layers.map((l) => l.name).join(' / ') || '整体观察'
      if (layers.length) {
        const [start, end] = assemblyWindow(h.node)
        layerCount++
        action += ' · 分层 ' + start + '–' + end
        for (const l of layers)
          layerRows.push([
            h.name,
            h.node,
            l.name,
            l.id,
            'explore-parts',
            start,
            end,
            l.matches.source,
          ])
      }
      if (h.id.startsWith('door_')) {
        const hinge = p.actions
          .find((a) => a.id === 'open-doors')
          .motion.tracks.find((t) => t.node === h.node)
        assert.equal(hinge.type, 'rotate')
        assert.deepEqual(hinge.axis, [1, 0, 0])
        assert.ok(hinge.angle < 0)
        action = 'open-doors · 抬起 / ' + action
      }
    }
    for (const ref of note.refs.split(' ')) assert.ok(references[ref], ref)
    if (note.name) h.name = note.name
    h.description = note.description
    const values = [
      model,
      note.refs,
      h.group,
      h.node,
      h.name,
      h.description,
      action,
      note.certainty,
      sources,
      related,
      h.id,
    ]
    assert.ok(
      values.every((v) => typeof v === 'string' && v.length),
      h.id,
    )
    rows.push(values)
  }
  for (const field of ['name', 'node', 'id'])
    assert.equal(new Set(p.hotspots.map((h) => h[field])).size, count, template + ' ' + field)
  if (model === '汽车') {
    assert.ok(channels.has('explore-parts'))
    assert.equal(layerCount, 16)
    assert.equal(layerRows.length, 64)
  }
  const changed = p.hotspots.filter(
    (h, i) =>
      h.name !== before.hotspots[i].name || h.description !== before.hotspots[i].description,
  )
  if (!write)
    assert.deepEqual(
      changed.map((h) => h.id).slice(0, 5),
      [],
      template + ' copy differs, check --write',
    )
  if (!write) assert.deepEqual(p.guide, before.guide)
  if (write && JSON.stringify(before) !== JSON.stringify(p))
    edits.push([path, await jsonText(item)])
  summary.push({ model, count, updated: changed.length, stages: p.guide.length, hash })
}
assert.equal(rows.length, 1435)
for (const [path, contents] of edits) await writeFile(path, contents)
await csv(archive + '/components.csv', [names, ...rows])
await csv(archive + '/strokes.csv', strokes)
await csv(archive + '/layers.csv', layerRows)
const template = await readFile(new URL('./mechanics.html', import.meta.url), 'utf8')
const data = JSON.stringify({ rows, references }).replaceAll('<', '\\u003c')
assert.equal(template.split('__MECHANICS_DATA__').length, 2)
await writeFile(
  archive + '/index.html',
  template.replace('__MECHANICS_DATA__', () => data),
)
console.log(
  JSON.stringify(
    {
      summary,
      components: rows.length,
      chains: strokes.length - 1,
      layers: layerRows.length - 1,
      archive,
    },
    null,
    2,
  ),
)
