import { BufferAttribute, Color, Mesh, MeshStandardMaterial, type Group } from 'three'

// Use the source object boundaries in reventonGeometryMap. Both sides have
// identical face order after partitioning. Only colour the compact, owned
// result of shapeMesh; never add a colour attribute to the shared GLB.
export function finishSuspension(root: Group, restore: (() => void)[]) {
  const arms = new Color(0x868b92),
    duct = new Color(0x353c42)
  const spring = new Color(0x464f59),
    shaft = new Color(0xb3b8bf)
  const material = new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.53,
    roughness: 0.42,
  })
  material.name = 'Suspension links and cooling ducts'
  restore.push(() => material.dispose())
  for (const side of ['left', 'right'])
    for (const axle of ['front', 'rear']) {
      const mesh = root.getObjectByName('fixed__15023__suspension_' + axle + '_' + side)
      const front = axle === 'front'
      if (
        !(mesh instanceof Mesh) ||
        mesh.geometry.index?.count !== (front ? 11093 : 4749) * 3 ||
        mesh.geometry.hasAttribute('color')
      )
        throw new Error('悬架分段或颜色属性发生变化')
      const geometry = mesh.geometry
      const index = geometry.index!
      const color = new BufferAttribute(
        new Uint8Array(geometry.getAttribute('position').count * 3),
        3,
        true,
      )
      function paint(first: number, end: number, tint: Color) {
        for (let i = first * 3; i < end * 3; i++)
          color.setXYZ(index.getX(i), tint.r, tint.g, tint.b)
      }
      paint(0, index.count / 3, arms)
      if (front) {
        paint(1054, 1870, shaft) // 25629–32, 25660–63
        paint(9718, 9934, duct)
        paint(9934, 10748, spring)
        paint(10748, 11093, duct)
      } else {
        paint(0, 1475, duct)
        paint(2099, 2221, shaft)
      }
      const previous = mesh.material
      geometry.setAttribute('color', color)
      mesh.material = material
      // shapeMesh owns this geometry, including the added attribute, until disposal.
      restore.push(() => {
        mesh.material = previous
      })
    }
}
