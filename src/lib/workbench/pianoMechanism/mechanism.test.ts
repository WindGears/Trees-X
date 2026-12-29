import { readFileSync } from 'node:fs'
import {
  Box3,
  Matrix4,
  Mesh,
  ShapeUtils,
  Vector3,
  type Vector2Like,
  type MeshStandardMaterial,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { describe, expect, it, vi } from 'vitest'
import { parseProduct } from '../api'
import { bindPiano } from '../pianoAdapter'
import { hasPianoStudy, chainStart, chainEnd, isNotePart } from '../pianoCandidate'
import { parsePianoRig } from '../pianoRig'
import { register } from './register'
import { course } from './scale'
import { drive, impact, keyX, keyY, hammerX, hammerY } from './drive'
const dir = 'public/models/bundles/kimi-piano/v1/'
const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'))
const product = parseProduct(read('server/src/main/resources/presentations/piano-kimi-v1.json'))
const { presentation: p } = product
const data = read(dir + 'rig.json')
const rig = parsePianoRig(data)
const { notes, used, rest } = register(rig.parts)

describe('grand action at the recovered bundle addresses', () => {
  it('pairs a new catalog only with the matching GLB and accounts for all structural and playable addresses', () => {
    expect(hasPianoStudy(p)).toBe(true)
    expect(hasPianoStudy({ ...p, views: p.views.filter((v) => v.id !== 'piano-key-action') })).toBe(
      false,
    )
    const source = p.source
    if (p.version !== 3 || source.kind !== 'glb') throw Error()
    expect(
      hasPianoStudy({
        ...p,
        source: { ...source, bundle: { ...source.bundle, sha256: '00'.repeat(32) } },
      }),
    ).toBe(false)
    expect([used.size, rest.length, notes.length]).toEqual([758, 65, 88])
    expect(notes.filter((n) => n.accidental)).toHaveLength(36)
    expect(notes.filter((n) => n.slot.under !== undefined)).toHaveLength(71)
    expect(notes.reduce((s, n) => s + course(n.i).count, 0)).toBe(230)
    expect([notes[0]!.pitch, notes[39]!.pitch, notes[87]!.pitch]).toEqual(['A0', 'C4', 'C8'])
    expect(p.hotspots[notes[39]!.slot.wippen]!.marker).toBe(true)
    expect(p.hotspots[814]!.marker).toBe(true)
    for (const [i, h] of p.hotspots.entries()) {
      expect(h.node).toBe(rig.parts[i]!.node)
      const entry = used.get(i)
      expect(isNotePart(h.node)).toBe(Boolean(entry))
      if (entry) expect(h.name.endsWith(' · ' + entry.note.pitch)).toBe(true)
    }
    expect(isNotePart('piano-part-823')).toBe(false)
    expect(isNotePart('part-097')).toBe(false)
    expect(() => register(rig.parts.slice(1))).toThrow()
  })
  it('keeps fixed centres and separates launch, release, rebound, and sustain', () => {
    const pose = drive()
    const lever = new Vector3(keyX, keyY, 0),
      pin = new Vector3(hammerX, hammerY, 0)
    const rest = pose(0)
    expect(rest.lift).toBeCloseTo(0, 10)
    expect(pose(0.35).kick).toBe(0)
    const before = pose(0.35).angle
    const strike = pose(0.422)
    expect(strike.angle).toBe(impact)
    expect(before).toBeLessThan(impact)
    expect(strike.lift).toBeGreaterThan(0.004)
    expect(strike.kick).toBeGreaterThan(0)
    const drop = pose(0.6).angle
    expect(drop).toBeLessThan(impact)
    expect(pose(0.787).angle).toBeGreaterThan(drop)
    expect(pose(0.862).kick).toBe(0)
    const foot = pose(0, 1)
    expect(foot.lift).toBeGreaterThan(0.005)
    expect(foot.angle).toBe(0)
    expect(foot.travel).toBe(0)
    for (let i = 0; i <= 1000; i++) {
      const state = pose(i / 1000)
      expect(lever.clone().applyMatrix4(state.key).distanceTo(lever)).toBeLessThan(1e-12)
      expect(pin.clone().applyMatrix4(state.hammer).distanceTo(pin)).toBeLessThan(1e-12)
      expect(state.angle >= -1e-8 && state.angle <= impact).toBe(true)
      expect(state.lift >= -1e-8 && state.lift < 0.01).toBe(true)
    }
    expect(pose(1).hammer.equals(new Matrix4())).toBe(true)
  })
  it('checks every extruded outline, fits the actual GLB, and releases shared variants once', async () => {
    const { source } = p
    if (source.kind !== 'glb') throw Error()
    vi.stubGlobal('self', globalThis)
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }))
    const gltf = await new GLTFLoader()
      .parseAsync(new Uint8Array(readFileSync(dir + 'model.glb')).buffer, '')
      .finally(() => vi.unstubAllGlobals())
    const raw = gltf.scene.getObjectByName('piano-surface-9') as Mesh
    const original = raw.material as MeshStandardMaterial
    const materialState = () => [
      original.transparent,
      original.depthWrite,
      original.opacity,
      original.envMapIntensity,
    ]
    const saved = materialState()
    const rawDispose = vi.spyOn(raw.geometry, 'dispose')
    const old = ShapeUtils.triangulateShape
    const polygons = vi.spyOn(ShapeUtils, 'triangulateShape').mockImplementation((outer, holes) => {
      const tri = old(outer, holes),
        rings = [outer, ...holes],
        coords = rings.flat()
      const wedge = (p: Vector2Like, q: Vector2Like, r: Vector2Like) =>
        (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)
      const valid = rings.reduce((a, r) => a + ShapeUtils.area(r), 0)
      const sum = tri.reduce(
        (s, t) => s + Math.abs(wedge(coords[t[0]!]!, coords[t[1]!]!, coords[t[2]!]!)) / 2,
        0,
      )
      if (valid <= 0 || Math.abs(valid - sum) > 1e-10) throw Error('Invalid piano extrusion')
      const edges = rings.flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as const))
      for (const [i, [p, q]] of edges.entries())
        for (let j = 0; j < i; j++) {
          const [a, b] = edges[j]!
          if (wedge(p, q, a) * wedge(p, q, b) < -1e-26 && wedge(a, b, p) * wedge(a, b, q) < -1e-26)
            throw Error('Self-intersecting piano profile')
        }
      return tri
    })
    const release = vi.fn()
    const scene = bindPiano(product, source, gltf.scene, gltf.animations, data, release)
    const group = scene.root.getObjectByName('piano-fitted-study')!
    const table = scene.root.getObjectByName('piano-parts-table')!
    const get = (i: number) => scene.nodes.get(rig.parts[i]!.node)!
    const note = notes[39]!,
      slot = note.slot
    const hammer = get(slot.hammer).children[0] as Mesh
    const m = hammer.material as MeshStandardMaterial
    const geo = vi.spyOn(hammer.geometry, 'dispose')
    const finish = vi.spyOn(m, 'dispose')
    const grain = vi.spyOn(m.map!, 'dispose')
    const tex = vi.spyOn(m.metalnessMap!, 'dispose')
    const pose = (t: number) => {
      scene.pose['sound-path'] = t / 7
      scene.apply()
    }
    try {
      expect(polygons.mock.calls.length).toBeGreaterThan(1500)
      expect(group.children.length).toBe(823)
      expect(scene.root.getObjectByName('piano-study')).toBe(scene.nodes.get('piano-study'))
      expect(scene.root.userData.triangles).toBeLessThan(scene.root.userData.sourceTriangles)
      expect(get(slot.wippen).children.length).toBe(3)
      expect(scene.nodeForHit(hammer)).toBe(get(slot.hammer))
      const a = hammer.matrixWorld.clone()
      pose(1)
      expect(hammer.matrixWorld.equals(a)).toBe(false)
      pose(7)
      expect(group.visible).toBe(false)
      expect(table.visible).toBe(true)
      const proxy = table.children.find(
        (o) => o.userData.pianoPart === get(slot.hammer).name,
      ) as Mesh
      expect(proxy.geometry).toBe(hammer.geometry)
      expect(scene.nodeForHit(proxy)).toBe(get(slot.hammer))
      const bounds = new Box3()
      scene.select(get(18).name, 'assembly')
      expect(table.visible).toBe(false)
      expect(hammer.visible).toBe(false)
      expect(scene.selectionBounds?.(bounds)).toBe(true)
      expect(scene.point(get(slot.hammer).name, new Vector3())).toBeTruthy()
      scene.select(get(slot.hammer).name, 'linkage')
      const section = scene.root.getObjectByName('piano-bearing-section') as Mesh
      const sliced = vi.spyOn(section.geometry, 'dispose')
      expect(scene.selectionBounds?.(bounds)).toBe(true)
      expect(bounds.max.x - bounds.min.x).toBeLessThan(0.9)
      expect(hammer.visible).toBe(true)
      expect(get(notes[40]!.slot.key).children[0]!.visible).toBe(false)
      pose(chainStart)
      expect(hammer.matrixWorld.equals(a)).toBe(true)
      pose(1)
      expect(hammer.matrixWorld.equals(a)).toBe(false)
      pose(chainEnd)
      expect(hammer.matrixWorld.equals(a)).toBe(true)
      scene.select(get(814).name, 'linkage')
      expect(sliced).toHaveBeenCalledTimes(1)
      expect(section.parent).toBeNull()
      expect(scene.selectionBounds?.(bounds)).toBe(true)
      expect(get(718).children[0]!.visible).toBe(true)
      expect(get(811).children[0]!.visible).toBe(false)
      expect(get(814).children[0]!.visible).toBe(true)
      pose(6)
      for (const n of notes) {
        if (n.slot.damper === undefined) continue
        const head = get(n.slot.damper).children[0]!
        expect(head.visible).toBe(true)
        expect(head.matrix.elements[13]).toBeGreaterThan(0.005)
      }
      pose(6.18)
      expect(get(814).children[0]!.matrix.equals(new Matrix4())).toBe(true)
      scene.select()
      pose(6)
      expect(get(814).children[0]!.matrix.equals(new Matrix4())).toBe(false)
      expect(get(811).children[0]!.matrix.equals(new Matrix4())).toBe(true)
      expect(get(809).children[0]!.matrix.equals(new Matrix4())).toBe(true)
      expect(get(notes[40]!.slot.key).children[0]!.visible).toBe(true)
    } finally {
      polygons.mockRestore()
      scene.dispose()
      scene.dispose()
    }
    expect(release).toHaveBeenCalledTimes(1)
    expect(rawDispose).not.toHaveBeenCalled()
    expect(geo).toHaveBeenCalledTimes(1)
    expect(finish).toHaveBeenCalledTimes(1)
    expect(tex).toHaveBeenCalledTimes(1)
    expect(grain).toHaveBeenCalledTimes(1)
    expect(materialState()).toEqual(saved)
    expect(scene.root.children).toHaveLength(0)
  }, 60000)
})
