import {
  CylinderGeometry,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Vector2,
  Vector3,
  type Mesh,
} from 'three'

/** Rebuild the two cap surfaces around the tyre axis in the rim's local frame.
 * Some insert meshes are mirrored in their own coordinate systems. Bake that
 * change of basis into the new geometry; leave both motion bindings intact. */
export function neutralHub(tyre: Mesh, trim: Mesh, insert: Mesh, front: boolean, side: number) {
  tyre.updateMatrix()
  trim.updateMatrix()
  insert.updateMatrix()
  const intoTrim = trim.matrix.clone().invert().multiply(tyre.matrix)
  const intoInsert = new Matrix4().copy(insert.matrix).invert().multiply(trim.matrix)
  if (!tyre.geometry.boundingBox) tyre.geometry.computeBoundingBox()
  const bounds = tyre.geometry.boundingBox!
  const center = bounds.getCenter(new Vector3()).applyMatrix4(intoTrim)
  // The front and rear rims have different recess diameters. Keep the shoulder
  // inside the lip and the face proud of the old mounting surface.
  center.x = (front ? 0.9135 : 0.9415) * side
  const radius = front ? 0.0373 : 0.0398
  const profile = [
    new Vector2(radius - 0.005, -0.0018),
    new Vector2(radius - 0.005, 0.00065),
    new Vector2(radius - 0.0046, 0.00105),
    new Vector2(radius - 0.0039, 0.00115),
    new Vector2(radius - 0.0032, 0.00105),
    new Vector2(radius - 0.0008, 0.00025),
    new Vector2(radius, -0.00045),
    new Vector2(radius, -0.0035),
  ]
  // LatheGeometry expects bottom-to-top winding on the outer wall.
  const ring = new LatheGeometry(profile.reverse(), 64)
  const face = new CylinderGeometry(radius - 0.0049, radius - 0.0049, 0.0025, 64)
  face.translate(0, -0.0009, 0)
  for (const surface of [ring, face]) {
    surface.rotateZ((-side * Math.PI) / 2)
    surface.translate(center.x, center.y, center.z)
  }
  face.applyMatrix4(intoInsert)
  // A reflection flips the orientation of the transformed triangle, but
  // applyMatrix4 already transformed its normal by the inverse transpose.
  // WebGL and Blender cull the outward cap unless the winding also changes.
  if (intoInsert.determinant() < 0) {
    const index = face.getIndex()!
    for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1)
      index.setX(i + 1, index.getX(i + 2))
      index.setX(i + 2, b)
    }
  }
  return {
    ring,
    face,
    rimMaterial: new MeshStandardMaterial({
      name: 'Satin machined cap rim',
      color: 0x898d94,
      metalness: 0.84,
      roughness: 0.34,
    }),
    faceMaterial: new MeshStandardMaterial({
      name: 'Graphite cap face',
      color: 0x40444c,
      metalness: 0.68,
      roughness: 0.37,
    }),
  }
}
