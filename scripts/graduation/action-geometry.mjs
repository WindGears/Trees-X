import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Group,
  Matrix4,
  Vector3,
  Box3,
} from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { flatTargets } from './flat-targets.mjs'
import { loadTS } from './stroke-geometry.mjs'
import { json } from './evidence-files.mjs'

// Keep the actual glTF primitive transforms (including the decal offsets).
// Textures do not affect a triangle intersection and are not decoded here.
export async function loadAssembly(version = 'v1', { shape = true } = {}) {
  const path = 'public/models/bundles/kimi-typewriter/' + version + '/'
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(path + 'model.glb')
  const all = new Map(
    doc
      .getRoot()
      .listNodes()
      .map((n) => [n.getName(), n]),
  )
  const materials = new Map(),
    geometries = new Map()
  const root = new Group(),
    nodes = new Map()
  const rig = await json(path + 'rig.json')
  function convert(n) {
    const primitives = n.getMesh()?.listPrimitives()
    const p = primitives?.[0]
    if ((primitives?.length ?? 0) > 1) throw Error('Unexpected material group')
    let obj
    if (p) {
      const name = p.getMaterial().getName()
      if (!materials.has(name)) materials.set(name, new MeshStandardMaterial({ name }))
      if (!geometries.has(p)) {
        const geo = new BufferGeometry()
        if (p.getIndices()) geo.setIndex(new BufferAttribute(p.getIndices().getArray(), 1))
        for (const key of ['POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0', 'TEXCOORD_1']) {
          const a = p.getAttribute(key)
          if (a)
            geo.setAttribute(
              key === 'TEXCOORD_0' ? 'uv' : key === 'TEXCOORD_1' ? 'uv1' : key.toLowerCase(),
              new BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()),
            )
        }
        geometries.set(p, geo)
      }
      obj = new Mesh(geometries.get(p), materials.get(name))
    } else obj = new Group()
    obj.name = n.getName()
    obj.userData = n.getExtras()
    new Matrix4().fromArray(n.getMatrix()).decompose(obj.position, obj.quaternion, obj.scale)
    for (const c of n.listChildren()) obj.add(convert(c))
    return obj
  }
  for (const part of rig.parts) {
    const node = convert(all.get(part.node))
    nodes.set(part.node, node)
    root.add(node)
  }
  const { applyTypewriterShell } = await loadTS('typewriterShell')
  const shell = shape ? applyTypewriterShell(root) : undefined
  return {
    root,
    nodes,
    parts: rig.parts,
    dispose() {
      shell?.dispose()
      for (const g of geometries.values()) g.dispose()
      for (const m of materials.values()) m.dispose()
    },
  }
}

export function colliders(nodes) {
  const point = new Vector3()
  const items = Array.from(nodes.values(), (node) => {
    const coords = [],
      flexible = []
    for (const mesh of node.children) {
      if (mesh.matrixAutoUpdate) mesh.updateMatrix()
      if (mesh.userData.flexibleLead || mesh.userData.movingSurface)
        flexible.push({ mesh, offset: coords.length / 3 })
      const xyz = mesh.geometry.getAttribute('position'),
        index = mesh.geometry.index
      for (let i = 0; i < (index?.count ?? xyz.count); i++) {
        point.fromBufferAttribute(xyz, index ? index.getX(i) : i).applyMatrix4(mesh.matrix)
        coords.push(point.x, point.y, point.z)
      }
    }
    const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(coords, 3))
    g.computeBoundingBox()
    g.boundsTree = new MeshBVH(g)
    return {
      id: node.userData.partId,
      node,
      geometry: g,
      flexible,
      box: new Box3(),
      inverse: new Matrix4(),
      matrix: node.matrix,
    }
  })
  function update(active = items) {
    for (const a of active) {
      if (a.flexible.length) {
        const dst = a.geometry.getAttribute('position')
        for (const { mesh, offset } of a.flexible) {
          const xyz = mesh.geometry.getAttribute('position'),
            index = mesh.geometry.index
          for (let i = 0; i < (index?.count ?? xyz.count); i++) {
            point.fromBufferAttribute(xyz, index ? index.getX(i) : i).applyMatrix4(mesh.matrix)
            dst.setXYZ(i + offset, point.x, point.y, point.z)
          }
        }
        a.geometry.computeBoundingBox()
        a.geometry.boundsTree.refit()
      }
      a.node.updateMatrix()
      a.inverse.copy(a.matrix).invert()
      a.box.copy(a.geometry.boundingBox).applyMatrix4(a.matrix)
    }
  }
  update()
  return { items, update, dispose: () => items.forEach((a) => a.geometry.dispose()) }
}

// Read measurements directly from the assembled runtime rig. The old JSON
// supplies stable IDs only. Its local pivots belong to the unmodified GLB.
export async function actionLedger(presentation) {
  const source = await loadAssembly()
  const { assembleTypewriter } = await loadTS('typewriterMechanism/index')
  const rig = assembleTypewriter(source.parts, source.nodes, presentation)
  try {
    const { profileLabel } = await loadTS('typewriterMechanism/profiles')
    const anchors = await flatTargets(source, rig, presentation)
    const vector = (v) => v.toArray().map((x) => Number(x.toFixed(8)))
    const rows = rig.chains
      .map((c) => {
        rig.apply({ [c.channel]: 1 })
        return {
          index: c.index,
          slot: c.slot,
          key: c.cap.userData.partId,
          link: c.link.userData.partId,
          length: Number(c.length.toFixed(8)),
          lever: {
            id: c.lever.userData.partId,
            pivot: vector(c.mount),
            radians: Number(c.lever.rotation.x.toFixed(8)),
          },
          bar: { id: c.bar.userData.partId, pivot: vector(c.pivot), radians: -Math.PI / 2 },
        }
      })
      .sort((a, b) => a.index - b.index)
    return {
      rows,
      references: rig.references,
      anchors,
      profileLabel,
    }
  } finally {
    rig.dispose()
    source.dispose()
  }
}
