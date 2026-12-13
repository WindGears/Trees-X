import {
  Box3,
  Matrix4,
  Mesh,
  type Vector3,
  type Group,
  type Raycaster,
  type Intersection,
} from 'three'
import { assemblyLayers } from './reventonLayers'

/** A display-only filter. Sending hidden meshes to no camera layer keeps their
 * transforms, material bindings and DDGI proxy topology intact. */
export function createCarInspection(model: Group, groups: ReadonlyMap<string, { meshes: Mesh[] }>) {
  const meshes: Mesh[] = []
  const shell: Mesh[] = []
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    meshes.push(node)
    if (node.parent === model) shell.push(node)
  })
  const previous = new Map<Mesh, number>()
  const scratch = new Box3()
  const relative = new Matrix4()
  let tire: Mesh | undefined
  let selection: Mesh[] = []
  const hits: Intersection[] = []
  let assembly: string | undefined
  function clear() {
    for (const [mesh, mask] of previous) mesh.layers.mask = mask
    previous.clear()
    assembly = undefined
    hits.length = 0
    tire = undefined
    selection = []
  }
  return {
    clear,
    shell,
    get isolated() {
      return previous.size > 0
    },
    select(name?: string, scope?: string) {
      clear()
      if (!name) return false
      const members = name === model.name ? shell : groups.get(name)?.meshes
      if (!members?.length) return false
      selection = members
      if (name.startsWith('Motion__Wheel_'))
        tire = members.find((m) => /__(15411|15491)$/.test(m.name))
      if (!scope) return false
      if (scope !== 'assembly') {
        const layer = assemblyLayers(name).find((item) => item.id === scope)
        if (!layer) return false
        const subset = members.filter((m) => layer.matches.test(m.name))
        if (!subset.length) return false
        selection = subset
      }
      if (scope === 'assembly' && assemblyLayers(name).length) assembly = name
      const keep = new Set(selection)
      for (const mesh of meshes) {
        if (keep.has(mesh)) continue
        previous.set(mesh, mesh.layers.mask)
        mesh.layers.disableAll()
      }
      return true
    },
    pickLayer(raycaster: Raycaster) {
      if (!assembly) return
      hits.length = 0
      raycaster.intersectObjects(selection, false, hits)
      const hit = hits[0]
      if (!hit) return
      const layer = assemblyLayers(assembly).find((item) => item.matches.test(hit.object.name))
      if (layer) return { node: assembly, layerId: layer.id, name: layer.name }
    },
    axis(result: Vector3) {
      if (!tire) return false
      result.set(1, 0, 0).transformDirection(tire.matrixWorld)
      const sign = tire.name.startsWith('wheel_1_') ? 1 : -1
      if (result.x * sign < 0) result.negate()
      return true
    },
    bounds(result: Box3, frame?: Matrix4) {
      result.makeEmpty()
      for (const mesh of selection) {
        const box = mesh.geometry.boundingBox
        if (box)
          result.union(
            scratch
              .copy(box)
              .applyMatrix4(
                frame ? relative.multiplyMatrices(frame, mesh.matrixWorld) : mesh.matrixWorld,
              ),
          )
      }
      return !result.isEmpty()
    },
  }
}
