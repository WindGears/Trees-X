import { Mesh, type Object3D } from 'three'
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu'
import {
  cameraPosition,
  float,
  mix,
  positionWorld,
  reflector,
  screenSize,
  screenUV,
  vec2,
  vec4,
} from 'three/tsl'
import { bindProductReflectionCapture } from './productReflectionCapture'
import { bindReflectionProjection } from './reflectionProjection'

/** Half-resolution product-only floor reflection for the piano concert bay. */
export function createPianoFloorReflection(floor: Mesh, product: Object3D) {
  const geometry = floor.geometry.clone(),
    material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false }),
    reflected = reflector({ resolutionScale: 0.5, samples: 0, bounces: false }),
    mesh = new Mesh(geometry, material)
  let releaseProjection: (() => void) | undefined, releaseCapture: (() => void) | undefined
  try {
    releaseProjection = bindReflectionProjection(reflected)
    releaseCapture = bindProductReflectionCapture(reflected, product)
  } catch (error) {
    releaseProjection?.()
    reflected.dispose()
    geometry.dispose()
    material.dispose()
    throw error
  }
  let filtered: Node<'vec4'> = vec4(0)
  const weights = [1, 2, 1]
  const step = vec2(1.5).div(screenSize.mul(0.5))
  // Filter premultiplied coverage and radiance together; no white background halo.
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 3; x++)
      filtered = filtered.add(
        reflected
          .sample(screenUV.flipX().add(vec2(x - 1, y - 1).mul(step)))
          .mul((weights[x]! * weights[y]!) / 16),
      )
  const grazing = cameraPosition.sub(positionWorld).normalize().y.abs().oneMinus().pow(4)
  material.colorNode = filtered.rgb.div(filtered.a.max(1e-5))
  material.opacityNode = filtered.a.clamp().mul(mix(float(0.06), float(0.24), grazing))
  material.name = 'Trees X / piano-only soft floor reflection'
  mesh.name = 'Trees X / piano bay reflection'
  mesh.position.copy(floor.position)
  mesh.position.y += 0.0004
  mesh.renderOrder = 1
  mesh.userData.traceExclude = true
  mesh.userData.reflectionCapture = 'piano-premultiplied-coverage'
  reflected.target.rotation.x = -Math.PI / 2
  mesh.add(reflected.target)
  let disposed = false
  return {
    mesh,
    dispose() {
      if (disposed) return
      disposed = true
      mesh.removeFromParent()
      releaseCapture?.()
      releaseProjection?.()
      reflected.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
