import { Mesh, MeshStandardMaterial, type Group } from 'three'
import { carIndexView, disposeIndexView, sourceRanges, type Span } from './indexView'
import { neutralHub } from './neutralHub'
import { plainHoodPanel } from './hoodPanel'

export const neutralEdition = 'unbadged-v2'

// Half-open triangle ranges in the *unsplit* recovered GLB. Boundaries were
// checked against the source VPB object IDs, not inferred from material names.
// Never remove all chrome or all cabin graphics to hide individual emblems.
const cuts: Record<string, { triangles: number; remove: Span[] }> = {
  // The chrome faces and the raised sides of the intake lettering live
  // in two different materials. Keep the ribs (24720–31) and plenums.
  fixed__15023: {
    triangles: 231407,
    remove: [
      [150958, 151086], // 24716–19
      [151422, 151702], // 24740, 42, 45–48
      [152566, 154698], // 24757–62 including the two outlines
    ],
  },
  fixed__22170: { triangles: 1611, remove: [[0, 1611]] }, // 37838, 37842
  fixed__22247: { triangles: 86, remove: [[0, 86]] }, // 37839
  fixed__16262: {
    triangles: 26085,
    remove: [
      [480, 9588], // 23127, centre console
      [19814, 22725], // 24356..24358, tail lettering and dots
      [22725, 22773], // 24770..24773, intake dots
      [23757, 24573], // 24867,24868, intake lettering
    ],
  },
  fixed__18981: {
    triangles: 808,
    remove: [
      [135, 145],
      [273, 284],
      [370, 374],
    ], // 23370,23406,23429; seats and console
  },
  // Remove only the upper disc. Keep the separate airbag annotation.
  fixed__19061: { triangles: 112, remove: [[0, 56]] }, // 23109
  door_1__19061: { triangles: 24, remove: [[0, 24]] }, // 25458
  'door_-1__19061': { triangles: 24, remove: [[0, 24]] }, // 25452
}

function retainedSpans(input: readonly Span[], remove: readonly Span[]) {
  const keep: Span[] = []
  for (const [first, end] of input) {
    let cursor = first
    for (const [lo, hi] of remove) {
      if (hi <= cursor || lo >= end) continue
      if (cursor < lo) keep.push([cursor, lo])
      cursor = Math.min(end, hi)
    }
    if (cursor < end) keep.push([cursor, end])
  }
  return keep
}

/** A reversible local derivative of the two audited car bundles. It has no clock,
 * never edits loader attributes, and runs before shadows, picking and DDGI bind. */
export function applyNeutralEdition(model: Group) {
  const meshes = new Map<string, Mesh>()
  model.traverse((node) => {
    if (node instanceof Mesh) meshes.set(node.name, node)
  })
  // Test fixtures and independently authored models have no recovered badges.
  if (!meshes.has('fixed__22247')) return
  const restores: (() => void)[] = []
  let omittedObjects = 0
  const dispose = () => {
    for (let i = restores.length - 1; i >= 0; i--) restores[i]!()
    restores.length = 0
  }
  try {
    for (const [name, mesh] of meshes) {
      const original = name.split('__', 2).join('__')
      const rule = cuts[original]
      if (!rule) continue
      const previous = mesh.geometry
      const { source, spans } = sourceRanges(previous)
      if (source.index?.count !== rule.triangles * 3)
        throw new Error('汽车派生版本与源网格不符：' + name)
      const keep = retainedSpans(spans, rule.remove)
      const size = keep.reduce((total, [a, b]) => total + (b - a) * 3, 0)
      if (size === previous.index?.count) continue
      if (!size) {
        const parent = mesh.parent!
        const slot = parent.children.indexOf(mesh)
        mesh.removeFromParent()
        omittedObjects += Number(mesh.userData.source_object_count ?? 0)
        restores.push(() => {
          parent.add(mesh)
          parent.children.splice(slot, 0, parent.children.pop()!)
        })
      } else {
        const view = carIndexView(source, keep)
        mesh.geometry = view
        restores.push(() => {
          mesh.geometry = previous
          disposeIndexView(view)
        })
      }
    }
    const panel = meshes.get('fixed__20159__front_hood') ?? meshes.get('fixed__20159')
    if (!panel) throw new Error('缺少原始前舱盖外板。')
    const originalPanel = panel.geometry
    const smoothPanel = plainHoodPanel(originalPanel)
    panel.geometry = smoothPanel
    restores.push(() => {
      panel.geometry = originalPanel
      smoothPanel.dispose()
    })
    for (const side of [1, -1])
      for (const axle of [1, -1]) {
        const name = 'wheel_' + side + '_' + axle + '__'
        const trim = meshes.get(name + '22170'),
          insert = meshes.get(name + '16183')
        const tyre = meshes.get(name + (side === 1 ? '15491' : '15411'))
        if (
          !trim ||
          !insert ||
          !tyre ||
          trim.geometry.index?.count !== 2163 * 3 ||
          insert.geometry.index?.count !== 130 * 3 ||
          tyre.geometry.index?.count !== 49392 * 3 ||
          !(tyre.material instanceof MeshStandardMaterial)
        )
          throw new Error('轮心绑定不完整：' + name)
        const { ring, face, rimMaterial, faceMaterial } = neutralHub(
          tyre,
          trim,
          insert,
          axle === 1,
          side,
        )
        const oldRing = trim.geometry,
          oldFace = insert.geometry,
          oldTrim = trim.material,
          oldInsert = insert.material
        const rubber = tyre.material
        // Source image 26050 is a sidewall lettering normal. All tread grooves
        // are modelled, so the untouched 49,392 triangles and AO retain them.
        const plain = rubber.clone()
        plain.normalMap = null
        tyre.material = plain
        trim.geometry = ring
        trim.material = rimMaterial
        insert.geometry = face
        insert.material = faceMaterial
        restores.push(() => {
          trim.geometry = oldRing
          trim.material = oldTrim
          insert.geometry = oldFace
          insert.material = oldInsert
          tyre.material = rubber
          ring.dispose()
          face.dispose()
          rimMaterial.dispose()
          faceMaterial.dispose()
          plain.dispose()
        })
      }
    let triangles = 0
    model.traverse((node) => {
      if (node instanceof Mesh)
        triangles +=
          (node.geometry.index?.count ?? node.geometry.getAttribute('position').count) / 3
    })
    return { version: neutralEdition, triangles, omittedObjects, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
