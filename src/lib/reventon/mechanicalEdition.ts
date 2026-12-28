import { Mesh, type Group } from 'three'
import { fitCabin } from './cabinPanels'
import { fitExhaust } from './exhaustBranches'
import { fitHeadlights } from './fittedLights'
import { fitLiners } from './fittedLinings'
import { rearDampers } from './rearDampers'
import { finishSuspension } from './suspensionFinish'
import { fitRunningGear } from './wheelHubs'

// Applied only to the audited Reventon after source validation and badge
// removal, before any material, inspection, shadow or trace views are made.
export function fitCarMechanisms(root: Group) {
  const restores: (() => void)[] = []
  const dispose = () => {
    for (let i = restores.length - 1; i >= 0; i--) restores[i]!()
    restores.length = 0
  }
  try {
    fitRunningGear(root, restores)
    fitCabin(root, restores)
    fitLiners(root, restores)
    fitHeadlights(root, restores)
    rearDampers(root, restores)
    finishSuspension(root, restores)
    fitExhaust(root, restores)
    let triangles = 0
    root.traverse((node) => {
      if (node instanceof Mesh)
        triangles +=
          (node.geometry.index?.count ?? node.geometry.getAttribute('position').count) / 3
    })
    return { triangles, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
