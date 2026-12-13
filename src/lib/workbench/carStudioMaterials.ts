import { Mesh, MeshPhysicalMaterial, type Color, type Group } from 'three'
import type { CarStudioPaint, CarStudioTrim } from './carStudioQuality'
import { carPaintStudies, isCarPaintStudy } from './carPaintStudies'

const velvet = new Set(['18501', '18581', '19691'])
const leather = new Set(['18661', '19771'])
const chrome = new Set(['16262', '18270', '18347'])

/** VPB material IDs/names were checked against the original material records.
 * Keep maps, UVs, physical IOR and specular branches unchanged. Colors stay
 * native unless the explicit graphite art-direction candidate is selected. Values
 * are a reversible studio look on loaded materials, not source asset edits. */
export function applyCarStudioMaterials(
  model: Group,
  finishMaterials: readonly string[],
  paintLook: CarStudioPaint = 'source',
  trimLook: CarStudioTrim = 'source',
) {
  const finishes = new Set(finishMaterials),
    originals = new Map<
      MeshPhysicalMaterial,
      {
        roughness: number
        roughnessMap: MeshPhysicalMaterial['roughnessMap']
        aoMapIntensity: number
        metalness: number
        clearcoat: number
        clearcoatRoughness: number
        specularIntensity: number
        sheen: number
        sheenRoughness: number
        sheenColor: Color
        color: Color
      }
    >()
  let disposed = false
  const paintBaselines = new Map<
    MeshPhysicalMaterial,
    {
      color: Color
      metalness: number
      roughness: number
      clearcoat: number
      clearcoatRoughness: number
    }
  >()
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(material instanceof MeshPhysicalMaterial) || originals.has(material)) continue
      const id = /^Reventon \/ [^/]+ \/ (\d+)$/.exec(material.name)?.[1]
      if (!id) continue
      const verifiedTrim =
        trimLook === 'satin' &&
        /^Reventon \/ wheel_-?1_-?1 \/ /.test(material.name) &&
        material.userData.source_vpb_material_id === Number(id)
      const tire = verifiedTrim && (id === '15411' || id === '15491'),
        rim = verifiedTrim && id === '15731',
        disc = verifiedTrim && (id === '15889' || id === '16102'),
        hardware =
          trimLook === 'satin' &&
          material.userData.source_vpb_material_id === Number(id) &&
          (id === '15023' || id === '20664')
      const finish = finishes.has(material.name),
        glass = id === '15103' || id === '21865',
        paint = id === '20159',
        soft = velvet.has(id) || leather.has(id),
        metal = chrome.has(id) || id === '18029'
      if (!finish && !glass && !paint && !soft && !metal && !tire && !rim && !disc && !hardware)
        continue
      // Transparent trim and other lamp optics retain their original handling.
      if (!glass && (material.transparent || material.transmission > 0)) continue
      originals.set(material, {
        roughness: material.roughness,
        roughnessMap: material.roughnessMap,
        aoMapIntensity: material.aoMapIntensity,
        metalness: material.metalness,
        clearcoat: material.clearcoat,
        clearcoatRoughness: material.clearcoatRoughness,
        specularIntensity: material.specularIntensity,
        sheen: material.sheen,
        sheenRoughness: material.sheenRoughness,
        sheenColor: material.sheenColor.clone(),
        color: material.color.clone(),
      })
      if (finish || paint) {
        // Satin graphite with a separate broad coat highlight, never a chrome
        // conversion. Specular/IOR stay native so SSR support is not removed.
        material.roughness = finish ? 0.34 : 0.24
        material.clearcoat = finish ? 0.42 : 0.65
        material.clearcoatRoughness = finish ? 0.18 : 0.13
        if (
          isCarPaintStudy(paintLook) &&
          finish &&
          paint &&
          material.userData.source_vpb_material_id === 20159
        ) {
          const { color, ...parameters } = carPaintStudies[paintLook]
          material.color.set(color)
          Object.assign(material, parameters)
        }
      } else if (tire) {
        // Artistic dry rubber candidate. Keep authored tread normal/specular/AO;
        // the source left/right tints otherwise differ by a factor of two.
        material.color.setRGB(0.022, 0.023, 0.024)
        material.roughness = 0.68
        material.clearcoat = 0
      } else if (rim) {
        // Painted alloy remains dielectric; do not convert every wheel part to metal.
        material.color.set('#444850')
        material.roughness = 0.38
        material.clearcoat = 0.45
        material.clearcoatRoughness = 0.22
      } else if (disc) {
        // The recovered DISK F/R maps have almost no green-channel roughness.
        // Broaden the reflection on brushed metal. The original colour atlas,
        // occlusion and metallic channels still address their own UV sets.
        material.roughnessMap = null
        material.roughness = 0.48
        material.metalness = 0.58
        material.aoMapIntensity = 0.48
      } else if (hardware) {
        // These carbon-black mouldings share baked crevice shading with the
        // assembled car. Keep relief readable when their neighbours move away.
        material.color.set('#383b40')
        material.aoMapIntensity = 0.58
      } else if (glass) material.specularIntensity = 0.38
      else if (velvet.has(id)) {
        material.roughness = Math.max(material.roughness, 0.94)
        material.clearcoat = 0
        material.sheen = 0.1
        material.sheenRoughness = 0.8
        material.sheenColor.setRGB(0.4, 0.4, 0.4)
      } else if (leather.has(id)) {
        material.roughness = Math.max(material.roughness, 0.62)
        material.clearcoat = 0
      } else if (chrome.has(id)) material.roughness = Math.min(material.roughness, 0.21)
      else if (id === '18029') material.roughness = Math.min(material.roughness, 0.35)
      material.needsUpdate = true
      if (finish && paint && material.userData.source_vpb_material_id === 20159)
        paintBaselines.set(material, {
          color: material.color.clone(),
          metalness: material.metalness,
          roughness: material.roughness,
          clearcoat: material.clearcoat,
          clearcoatRoughness: material.clearcoatRoughness,
        })
    }
  })
  return {
    setPaint(look: CarStudioPaint) {
      if (disposed || paintBaselines.size === 0) return false
      for (const [material, baseline] of paintBaselines) {
        const values = isCarPaintStudy(look) ? carPaintStudies[look] : baseline
        const { color, ...parameters } = values
        const hadCoat = material.clearcoat > 0
        material.metalness = baseline.metalness
        Object.assign(material, parameters)
        material.color.set(color)
        if (hadCoat !== material.clearcoat > 0) material.needsUpdate = true
      }
      return true
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const [material, original] of originals) {
        const { sheenColor, color, ...scalars } = original
        Object.assign(material, scalars)
        material.sheenColor.copy(sheenColor)
        material.color.copy(color)
        material.needsUpdate = true
      }
      originals.clear()
      paintBaselines.clear()
    },
  }
}
